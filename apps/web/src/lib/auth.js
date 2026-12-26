export function getAdminKey() {
  return process.env.ADMIN_API_KEY || 'asl_admin_change_me_2026';
}

export function isAdminRequest(request) {
  const expected = getAdminKey();
  const headerKey = request.headers.get('x-admin-key');
  const authHeader = request.headers.get('authorization');
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const candidate = (headerKey || bearer || '').trim();
  if (!candidate) return false;
  return candidate === expected;
}

export function unauthorizedResponse() {
  return Response.json(
    { error: 'Unauthorized: valid admin key required' },
    { status: 401 }
  );
}
