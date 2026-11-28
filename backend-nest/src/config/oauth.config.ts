import { registerAs } from '@nestjs/config';

const apiDomain = process.env.API_DOMAIN?.replace(/^https?:\/\//, '').replace(/\/$/, '');
const defaultApiOrigin =
  process.env.NODE_ENV === 'production' && apiDomain
    ? `https://${apiDomain}`
    : 'http://localhost:3001';

export default registerAs('oauth', () => ({
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackUrl:
      process.env.GOOGLE_CALLBACK_URL || `${defaultApiOrigin}/api/v1/auth/google/callback`,
  },
  github: {
    clientId: process.env.GITHUB_CLIENT_ID,
    clientSecret: process.env.GITHUB_CLIENT_SECRET,
    callbackUrl:
      process.env.GITHUB_CALLBACK_URL || `${defaultApiOrigin}/api/v1/auth/github/callback`,
  },
  asana: {
    clientId: process.env.ASANA_CLIENT_ID,
    clientSecret: process.env.ASANA_CLIENT_SECRET,
  },
  clickup: {
    clientId: process.env.CLICKUP_CLIENT_ID,
    clientSecret: process.env.CLICKUP_CLIENT_SECRET,
  },
  harvest: {
    clientId: process.env.HARVEST_CLIENT_ID,
    clientSecret: process.env.HARVEST_CLIENT_SECRET,
  },
}));
