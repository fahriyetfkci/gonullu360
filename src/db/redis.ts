import Redis from 'ioredis';
import { config } from '../config';

export const redis = config.redisUrl
  ? new Redis(config.redisUrl, { lazyConnect: true, maxRetriesPerRequest: 1, enableOfflineQueue: false })
  : null;

let connecting: Promise<void> | undefined;

export async function connectRedis() {
  if (connecting) return connecting;
  if (redis?.status === 'wait') {
    connecting = redis.connect().then(() => undefined).finally(() => { connecting = undefined; });
    await connecting;
  }
}

export async function disconnectRedis() {
  if (redis && redis.status !== 'end') await redis.quit();
}
