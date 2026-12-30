import Redis from 'ioredis';
import { config } from '../config';

export const redis = config.redisUrl
  ? new Redis(config.redisUrl, { lazyConnect: true, maxRetriesPerRequest: 1 })
  : null;

function waitForReady(): Promise<void> {
  if (!redis || redis.status === 'ready') return Promise.resolve();
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      redis.off('ready', onReady);
      redis.off('error', onError);
    };
    const onReady = () => { cleanup(); resolve(); };
    const onError = (error: Error) => { cleanup(); reject(error); };
    redis.once('ready', onReady);
    redis.once('error', onError);
  });
}

export async function connectRedis() {
  if (!redis) return;
  if (redis.status === 'wait') await redis.connect();
  else await waitForReady();
}

export async function disconnectRedis() {
  if (redis && redis.status !== 'end') await redis.quit();
}
