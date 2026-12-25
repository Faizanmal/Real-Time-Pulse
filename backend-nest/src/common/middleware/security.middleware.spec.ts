import { ConfigService } from '@nestjs/config';

import { CacheService } from '../../cache/cache.service';

import { SecurityMiddleware } from './security.middleware';

function createMiddleware(blocked: boolean) {
  const config = {
    get: jest.fn((key: string) => (key === 'app.nodeEnv' ? 'production' : undefined)),
  } as unknown as ConfigService;
  const cache = {
    get: jest.fn().mockResolvedValue(blocked ? '{"reason":"test"}' : null),
    set: jest.fn().mockResolvedValue(undefined),
  } as unknown as CacheService;
  return { middleware: new SecurityMiddleware(config, cache), cache };
}

function createRes() {
  const res: any = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  res.setHeader = jest.fn();
  res.removeHeader = jest.fn();
  return res;
}

// Mirrors Express under Nest forRoutes('*'): req.path is '/', originalUrl is the full path.
function healthCheckReq(remoteAddress = '::ffff:127.0.0.1') {
  return {
    method: 'GET',
    path: '/',
    url: '/',
    originalUrl: '/api/v1/health/ready',
    query: {},
    headers: { host: '127.0.0.1:3000', 'user-agent': 'node' },
    socket: { remoteAddress },
  } as any;
}

describe('SecurityMiddleware local health check', () => {
  it('lets a loopback health check through even when loopback is blocked', async () => {
    const { middleware, cache } = createMiddleware(true);
    const res = createRes();
    const next = jest.fn();

    await middleware.use(healthCheckReq(), res, next);

    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
    expect(cache.set).not.toHaveBeenCalled();
  });

  it('does not exempt non-loopback callers on the health path', async () => {
    const { middleware } = createMiddleware(true);
    const res = createRes();
    const next = jest.fn();

    await middleware.use(healthCheckReq('172.18.0.2'), res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });
});
