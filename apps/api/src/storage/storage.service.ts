import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { createHash, createHmac } from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';

export type StorageProvider = 'local' | 's3' | 'r2';

export type StorageUploadInput = {
  key: string;
  body: Buffer;
  contentType?: string;
  contentEncoding?: string;
  metadata?: Record<string, string>;
};

export type StorageUploadResult = {
  provider: StorageProvider;
  key: string;
  url: string;
  size: number;
};

export type StorageHealthResult = {
  status: 'UP' | 'DOWN' | 'UNCONFIGURED';
  provider: StorageProvider;
  details?: string;
};

type StorageConfig = {
  provider: StorageProvider;
  basePath: string;
  endpoint?: string;
  region?: string;
  bucket?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  sessionToken?: string;
};

@Injectable()
export class StorageService {
  constructor(private readonly prisma: PrismaService) {}

  async uploadObject(input: StorageUploadInput): Promise<StorageUploadResult> {
    const config = await this.getConfig();
    if (config.provider === 'local' || !this.isRemoteConfigured(config)) {
      return this.uploadLocal(config, input);
    }

    return this.uploadRemote(config, input);
  }

  async deleteObject(keyOrUrl: string): Promise<void> {
    if (!keyOrUrl) {
      return;
    }

    const config = await this.getConfig();
    if (config.provider === 'local' || !this.isRemoteConfigured(config)) {
      const targetPath = path.isAbsolute(keyOrUrl)
        ? keyOrUrl
        : path.join(config.basePath, keyOrUrl.replace(/^[\\/]+/, ''));
      await fs.unlink(targetPath).catch(() => undefined);
      return;
    }

    const key = this.resolveRemoteKey(config, keyOrUrl);
    if (!key) {
      return;
    }

    await this.signedRequest(config, 'DELETE', key, Buffer.alloc(0), undefined, undefined, undefined, true);
  }

  async healthCheck(): Promise<StorageHealthResult> {
    const config = await this.getConfig();

    if (config.provider === 'local') {
      try {
        await fs.mkdir(config.basePath, { recursive: true });
        const probeFile = path.join(config.basePath, '.healthcheck.tmp');
        await fs.writeFile(probeFile, 'ok', 'utf8');
        await fs.unlink(probeFile);
        return { status: 'UP', provider: 'local', details: config.basePath };
      } catch (error: any) {
        return { status: 'DOWN', provider: 'local', details: error?.message || 'local_storage_error' };
      }
    }

    if (!this.isRemoteConfigured(config)) {
      return {
        status: 'UNCONFIGURED',
        provider: config.provider,
        details: 'Missing bucket, endpoint or credentials',
      };
    }

    try {
      await this.signedRequest(config, 'HEAD', '', Buffer.alloc(0), undefined, undefined, undefined, true, true);
      return {
        status: 'UP',
        provider: config.provider,
        details: `${config.bucket} @ ${config.endpoint}`,
      };
    } catch (error: any) {
      return {
        status: 'DOWN',
        provider: config.provider,
        details: error?.message || 'remote_storage_error',
      };
    }
  }

  private async uploadLocal(
    config: StorageConfig,
    input: StorageUploadInput,
  ): Promise<StorageUploadResult> {
    const normalizedKey = input.key.replace(/\\/g, '/').replace(/^\/+/, '');
    const fullPath = path.join(config.basePath, normalizedKey);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, input.body);

    return {
      provider: 'local',
      key: normalizedKey,
      url: fullPath,
      size: input.body.byteLength,
    };
  }

  private async uploadRemote(
    config: StorageConfig,
    input: StorageUploadInput,
  ): Promise<StorageUploadResult> {
    const normalizedKey = input.key.replace(/\\/g, '/').replace(/^\/+/, '');
    await this.signedRequest(
      config,
      'PUT',
      normalizedKey,
      input.body,
      input.contentType,
      input.contentEncoding,
      input.metadata,
    );

    const base = `${String(config.endpoint).replace(/\/$/, '')}/${config.bucket}`;
    return {
      provider: config.provider,
      key: normalizedKey,
      url: `${base}/${normalizedKey.split('/').map((segment) => encodeURIComponent(segment)).join('/')}`,
      size: input.body.byteLength,
    };
  }

  private async getConfig(): Promise<StorageConfig> {
    const settings = await this.getSettingMap([
      'storage_provider',
      'storage_path',
      's3_bucket',
      'storage_endpoint',
      'storage_region',
      'storage_access_key',
      'storage_secret_key',
      'storage_session_token',
    ]);

    const provider = String(
      process.env.STORAGE_PROVIDER || settings.storage_provider || 'local',
    ).toLowerCase();

    return {
      provider: provider === 's3' || provider === 'r2' ? (provider as StorageProvider) : 'local',
      basePath:
        process.env.STORAGE_PATH || settings.storage_path || path.join(process.cwd(), 'backups'),
      endpoint:
        process.env.STORAGE_ENDPOINT ||
        settings.storage_endpoint ||
        this.getDefaultEndpoint(provider, process.env.STORAGE_REGION || settings.storage_region),
      region: process.env.STORAGE_REGION || settings.storage_region || (provider === 'r2' ? 'auto' : 'us-east-1'),
      bucket: this.normalizeBucket(process.env.STORAGE_BUCKET || settings.s3_bucket),
      accessKeyId: process.env.STORAGE_ACCESS_KEY_ID || settings.storage_access_key,
      secretAccessKey: process.env.STORAGE_SECRET_ACCESS_KEY || settings.storage_secret_key,
      sessionToken: process.env.STORAGE_SESSION_TOKEN || settings.storage_session_token,
    };
  }

  private getDefaultEndpoint(provider: string, region?: string) {
    if (provider === 's3') {
      const resolvedRegion = region || 'us-east-1';
      return `https://s3.${resolvedRegion}.amazonaws.com`;
    }
    return undefined;
  }

  private normalizeBucket(bucket?: string) {
    if (!bucket) {
      return undefined;
    }
    return bucket.replace(/^s3:\/\//i, '').replace(/\/.+$/, '');
  }

  private isRemoteConfigured(config: StorageConfig) {
    return Boolean(
      config.bucket &&
        config.endpoint &&
        config.accessKeyId &&
        config.secretAccessKey,
    );
  }

  private resolveRemoteKey(config: StorageConfig, keyOrUrl: string) {
    if (!keyOrUrl) {
      return null;
    }

    if (!/^https?:\/\//i.test(keyOrUrl)) {
      return keyOrUrl.replace(/^\/+/, '');
    }

    try {
      const url = new URL(keyOrUrl);
      const prefix = `/${config.bucket}/`;
      if (url.pathname.startsWith(prefix)) {
        return decodeURIComponent(url.pathname.slice(prefix.length));
      }
      return decodeURIComponent(url.pathname.replace(/^\//, ''));
    } catch {
      return null;
    }
  }

  private async getSettingMap(keys: string[]) {
    return this.prisma.findPlatformSettingsMap(keys);
  }

  private sha256Hex(input: Buffer | string) {
    return createHash('sha256').update(input).digest('hex');
  }

  private hmac(key: Buffer | string, value: string) {
    return createHmac('sha256', key).update(value, 'utf8').digest();
  }

  private getSignatureKey(secret: string, dateStamp: string, region: string, service = 's3') {
    const kDate = this.hmac(`AWS4${secret}`, dateStamp);
    const kRegion = this.hmac(kDate, region);
    const kService = this.hmac(kRegion, service);
    return this.hmac(kService, 'aws4_request');
  }

  private buildCanonicalUri(bucket: string, key: string, bucketOnly = false) {
    if (bucketOnly) {
      return `/${encodeURIComponent(bucket)}`;
    }
    const normalizedKey = key
      .split('/')
      .filter(Boolean)
      .map((segment) => encodeURIComponent(segment))
      .join('/');
    return `/${encodeURIComponent(bucket)}${normalizedKey ? `/${normalizedKey}` : ''}`;
  }

  private async signedRequest(
    config: StorageConfig,
    method: 'PUT' | 'HEAD' | 'DELETE',
    key: string,
    body: Buffer,
    contentType?: string,
    contentEncoding?: string,
    metadata?: Record<string, string>,
    tolerateMissing = false,
    bucketOnly = false,
  ) {
    const endpoint = new URL(String(config.endpoint).replace(/\/$/, ''));
    const region = config.region || 'us-east-1';
    const host = endpoint.host;
    const canonicalUri = this.buildCanonicalUri(String(config.bucket), key, bucketOnly);
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const payloadHash = this.sha256Hex(body);

    const headers: Record<string, string> = {
      host,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
    };

    if (contentType) headers['content-type'] = contentType;
    if (contentEncoding) headers['content-encoding'] = contentEncoding;
    if (config.sessionToken) headers['x-amz-security-token'] = config.sessionToken;

    for (const [metaKey, metaValue] of Object.entries(metadata || {})) {
      headers[`x-amz-meta-${metaKey.toLowerCase()}`] = metaValue;
    }

    const signedHeaderKeys = Object.keys(headers).sort();
    const canonicalHeaders = signedHeaderKeys
      .map((header) => `${header}:${String(headers[header]).trim()}\n`)
      .join('');
    const signedHeaders = signedHeaderKeys.join(';');

    const canonicalRequest = [
      method,
      canonicalUri,
      '',
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n');

    const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      this.sha256Hex(canonicalRequest),
    ].join('\n');

    const signingKey = this.getSignatureKey(String(config.secretAccessKey), dateStamp, region);
    const signature = createHmac('sha256', signingKey).update(stringToSign, 'utf8').digest('hex');
    const authorization =
      `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

    const requestHeaders: Record<string, string> = {
      ...headers,
      Authorization: authorization,
    };

    const response = await fetch(`${endpoint.origin}${canonicalUri}`, {
      method,
      headers: requestHeaders,
      body: method === 'PUT' ? (body as any) : undefined,
    });

    if (!response.ok) {
      if (tolerateMissing && response.status === 404) {
        return;
      }
      const text = await response.text().catch(() => '');
      throw new Error(`Storage ${method} failed (${response.status}): ${text || response.statusText}`);
    }
  }
}
