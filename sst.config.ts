/// <reference path="./.sst/platform/config.d.ts" />

/**
 * LatentFader infrastructure.
 *
 *   - DynamoDB rate-limit table (TTL on `expires_at`)
 *   - Python 3.12 proxy Lambda with a Function URL (CORS handled in proxy/index.py)
 *   - S3 static-website bucket for the frontend, readable only from Cloudflare IPs.
 *     No CloudFront: point a proxied Cloudflare CNAME at the `websiteEndpoint` output.
 *
 * Secrets live in SSM Parameter Store as plain `String` parameters (no KMS / SecureString),
 * upper-case names: /LATENTFADER/<NAME> for production, /LATENTFADER/<STAGE>/<NAME> otherwise.
 *
 *   aws ssm put-parameter --type String --name /LATENTFADER/RUNPOD_API_KEY     --value rp_...
 *   aws ssm put-parameter --type String --name /LATENTFADER/RUNPOD_ENDPOINT_ID --value ...
 *   aws ssm put-parameter --type String --name /LATENTFADER/IP_HASH_SALT       --value "$(openssl rand -hex 32)"
 *
 * Deploy:  AWS_PROFILE=macmini-raj npx sst deploy --stage production
 */
const AWS_ACCOUNT_ID = "120221317545";
const DEFAULT_SITE_DOMAIN = "latentfader.roshansidequest.com";

export default $config({
  app(input) {
    return {
      name: "latentfader",
      removal: input?.stage === "production" ? "retain" : "remove",
      protect: input?.stage === "production",
      home: "aws",
      providers: { aws: { region: (process.env.AWS_REGION ?? "ap-south-1") as aws.Region } },
    };
  },
  async run() {
    const { execSync } = await import("node:child_process");
    const { createHash } = await import("node:crypto");
    const fs = await import("node:fs");
    const path = await import("node:path");

    const domain = process.env.SITE_DOMAIN ?? DEFAULT_SITE_DOMAIN; // also the bucket name
    const ssmPrefix =
      $app.stage === "production" ? "/LATENTFADER/" : `/LATENTFADER/${$app.stage.toUpperCase()}/`;

    // The proxy clamp must cover the data-driven slider range from extraction.
    const pcaMap = JSON.parse(fs.readFileSync("frontend/public/data/pca_map.json", "utf8"));
    const sliderLimit = Math.ceil(
      Math.max(...Object.values<any>(pcaMap.concepts).map((c) => Math.abs(c.alpha_max))),
    );

    // ---- API ---------------------------------------------------------------
    const table = new sst.aws.Dynamo("RateLimits", {
      fields: { ip_hash: "string" },
      primaryIndex: { hashKey: "ip_hash" },
      ttl: "expires_at",
    });

    const identity = await aws.getCallerIdentity({});
    if (identity.accountId !== AWS_ACCOUNT_ID) {
      throw new Error(`Refusing to deploy to account ${identity.accountId}; expected ${AWS_ACCOUNT_ID} (AWS_PROFILE=macmini-raj).`);
    }
    const region = aws.getRegionOutput({});

    const allowedOrigins = [`https://${domain}`, ...(process.env.EXTRA_ALLOWED_ORIGINS ?? "").split(",")]
      .map((o) => o.trim())
      .filter(Boolean);

    const proxy = new sst.aws.Function("Proxy", {
      runtime: "python3.12",
      handler: "proxy/index.handler",
      timeout: "120 seconds",
      memory: "256 MB",
      url: { cors: false }, // CORS is implemented in proxy/index.py
      environment: {
        RATE_LIMIT_TABLE: table.name,
        SSM_PREFIX: ssmPrefix,
        ALLOWED_ORIGINS: allowedOrigins.join(","),
        MAX_REQUESTS_PER_HOUR: process.env.MAX_REQUESTS_PER_HOUR ?? "15",
        SLIDER_LIMIT: String(sliderLimit),
      },
      permissions: [
        { actions: ["dynamodb:UpdateItem"], resources: [table.arn] },
        {
          // String parameters only; no kms:Decrypt is granted or needed.
          actions: ["ssm:GetParameters"],
          resources: [$interpolate`arn:aws:ssm:${region.region}:${identity.accountId}:parameter${ssmPrefix}*`],
        },
      ],
    });

    // ---- Static site: S3 website endpoint behind Cloudflare ----------------
    const bucket = new aws.s3.Bucket("Site", {
      bucket: domain, // must equal the Cloudflare hostname: S3 website routing uses the Host header
      forceDestroy: $app.stage !== "production",
    });
    new aws.s3.BucketOwnershipControls("SiteOwnership", {
      bucket: bucket.id,
      rule: { objectOwnership: "BucketOwnerEnforced" },
    });
    const publicAccess = new aws.s3.BucketPublicAccessBlock("SitePublicAccess", {
      bucket: bucket.id,
      blockPublicAcls: true,
      ignorePublicAcls: true,
      blockPublicPolicy: false,
      restrictPublicBuckets: false,
    });
    const website = new aws.s3.BucketWebsiteConfiguration("SiteWebsite", {
      bucket: bucket.id,
      indexDocument: { suffix: "index.html" },
      errorDocument: { key: "index.html" },
    });

    const cloudflareIps = await fetchCloudflareIps();
    new aws.s3.BucketPolicy(
      "SitePolicy",
      {
        bucket: bucket.id,
        policy: $jsonStringify({
          Version: "2012-10-17",
          Statement: [
            {
              Sid: "CloudflareRead",
              Effect: "Allow",
              Principal: "*",
              Action: "s3:GetObject",
              Resource: $interpolate`${bucket.arn}/*`,
              Condition: { IpAddress: { "aws:SourceIp": cloudflareIps } },
            },
          ],
        }),
      },
      { dependsOn: [publicAccess] },
    );

    // Build and upload the SPA. Live-mode config is written at deploy time as
    // config.json so the bundle doesn't need the API URL baked in.
    if (!$dev) {
      execSync("npm ci --no-audit --no-fund && npm run build", { cwd: "frontend", stdio: "inherit" });
      const dist = path.resolve("frontend/dist");
      const walk = (dir: string): string[] =>
        fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
          const p = path.join(dir, e.name);
          return e.isDirectory() ? walk(p) : [p];
        });
      for (const file of walk(dist)) {
        const key = path.relative(dist, file).split(path.sep).join("/");
        new aws.s3.BucketObjectv2(`SiteFile${createHash("sha1").update(key).digest("hex").slice(0, 12)}`, {
          bucket: bucket.id,
          key,
          source: new $util.asset.FileAsset(file),
          contentType: contentType(key),
          cacheControl: cacheControl(key),
        });
      }
    }
    new aws.s3.BucketObjectv2("SiteRuntimeConfig", {
      bucket: bucket.id,
      key: "config.json",
      content: $jsonStringify({ apiUrl: proxy.url, liveEnabled: process.env.ENABLE_LIVE_MODE !== "false" }),
      contentType: "application/json",
      cacheControl: "no-cache",
    });

    return {
      apiUrl: proxy.url,
      bucket: bucket.bucket,
      websiteEndpoint: website.websiteEndpoint,
      cloudflare: $interpolate`CNAME ${domain} -> ${website.websiteEndpoint} (proxied, SSL mode Flexible for this host)`,
      ssmPrefix,
    };
  },
});

async function fetchCloudflareIps(): Promise<string[]> {
  // Fallback snapshot of https://api.cloudflare.com/client/v4/ips (Dec 2026).
  const fallback = [
    "173.245.48.0/20", "103.21.244.0/22", "103.22.200.0/22", "103.31.4.0/22", "141.101.64.0/18",
    "108.162.192.0/18", "190.93.240.0/20", "188.114.96.0/20", "197.234.240.0/22", "198.41.128.0/17",
    "162.158.0.0/15", "104.16.0.0/13", "104.24.0.0/14", "172.64.0.0/13", "131.0.72.0/22",
    "2400:cb00::/32", "2606:4700::/32", "2803:f800::/32", "2405:b500::/32", "2405:8100::/32",
    "2a06:98c0::/29", "2c0f:f248::/32",
  ];
  try {
    const r = await fetch("https://api.cloudflare.com/client/v4/ips");
    const j: any = await r.json();
    const ips = [...(j?.result?.ipv4_cidrs ?? []), ...(j?.result?.ipv6_cidrs ?? [])];
    return ips.length ? ips : fallback;
  } catch {
    return fallback;
  }
}

function contentType(key: string): string {
  const ext = key.slice(key.lastIndexOf(".") + 1).toLowerCase();
  return (
    {
      html: "text/html; charset=utf-8",
      js: "text/javascript; charset=utf-8",
      css: "text/css; charset=utf-8",
      json: "application/json",
      svg: "image/svg+xml",
      png: "image/png",
      ico: "image/x-icon",
      woff2: "font/woff2",
      txt: "text/plain; charset=utf-8",
    } as Record<string, string>
  )[ext] ?? "application/octet-stream";
}

function cacheControl(key: string): string {
  if (key.startsWith("assets/")) return "public, max-age=31536000, immutable"; // content-hashed by Vite
  if (key.startsWith("data/")) return "public, max-age=300";
  return "no-cache"; // index.html and friends
}
