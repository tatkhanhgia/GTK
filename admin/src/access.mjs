import {createRemoteJWKSet, jwtVerify} from 'jose';

const providers = new Map();

export function verifyAccess(request, env, getKeys = issuer => {
  if (!providers.has(issuer)) providers.set(issuer, createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer)));
  return providers.get(issuer);
}) {
  return checkToken(request, env, getKeys);
}

async function checkToken(request, env, getKeys) {
  const issuer = env.ACCESS_ISSUER;
  const audience = env.ACCESS_AUD;
  const owners = new Set((env.OWNER_EMAIL ?? '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean));
  if (!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer ?? '') || !audience || !owners.size) {
    return {status:503};
  }
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) return {status:401};
  try {
    const {payload} = await jwtVerify(token, getKeys(issuer), {
      algorithms:['RS256'], issuer, audience, requiredClaims:['exp','iat','sub']
    });
    return typeof payload.email === 'string' && owners.has(payload.email.toLowerCase())
      ? {status:200} : {status:403};
  } catch {
    return {status:401};
  }
}
