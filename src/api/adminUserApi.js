/**
 * Admin user management API — GET /api/admin/users
 */

import { authFetch } from './httpClient.js';

const ADMIN_USERS = '/api/admin/users';

async function parseApiResponse(response) {
  let json;
  try {
    json = await response.json();
  } catch {
    if (response.status === 401) throw new Error('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.');
    if (response.status === 403) throw new Error('Chỉ tài khoản ADMIN mới xem được danh sách người dùng.');
    if (!response.ok) throw new Error(`Lỗi kết nối máy chủ (${response.status})`);
    return null;
  }

  if (json && typeof json.code === 'number') {
    if (json.code === 1000) return json.data;
    throw new Error(json.message || 'Thao tác không thành công');
  }
  if (!response.ok) {
    throw new Error(json?.message || `Yêu cầu thất bại (${response.status})`);
  }
  return json?.data !== undefined ? json.data : json;
}

async function request(url, options = {}) {
  return parseApiResponse(await authFetch(url, options));
}

export async function listAdminUsers({
  q = null,
  status = null,
  role = null,
  page = 0,
  size = 20
} = {}) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (status) params.set('status', status);
  if (role) params.set('role', role);
  params.set('page', String(page));
  params.set('size', String(size));
  return unwrapPage(await request(`${ADMIN_USERS}?${params.toString()}`));
}

export async function getAdminDesk() {
  const data = await request('/api/admin/desk');
  return {
    models: unwrapPage(data?.models),
    users: unwrapPage(data?.users),
    census: data?.census || null,
    r2Assets: Array.isArray(data?.r2Assets) ? data.r2Assets : [],
    r2Ok: data?.r2Ok !== false,
    modelsError: data?.modelsError || null,
    usersError: data?.usersError || null,
    r2Error: data?.r2Error || null
  };
}

function unwrapPage(data) {
  if (Array.isArray(data)) {
    return {
      items: data,
      totalElements: data.length,
      totalPages: 1,
      page: 0,
      size: data.length
    };
  }
  const items = data?.items || data?.content || [];
  return {
    items,
    totalElements: Number(data?.totalElements ?? items.length),
    totalPages: Number(data?.totalPages ?? 1),
    page: Number(data?.page ?? data?.number ?? 0),
    size: Number(data?.size ?? items.length)
  };
}

export async function updateAdminUser(id, payload) {
  return request(`${ADMIN_USERS}/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

/** Download every non-admin user's learning records, independent of list filters. */
export async function downloadLearningExport() {
  const response = await authFetch(`${ADMIN_USERS}/learning-export`, {
    headers: { Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    cache: 'no-store'
  });
  if (!response.ok) {
    await parseApiResponse(response);
    throw new Error('Không xuất được dữ liệu học. Hãy thử lại.');
  }
  if (!response.headers.get('Content-Type')?.includes('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')) {
    throw new Error('Máy chủ chưa trả về file dữ liệu học. Hãy thử lại sau.');
  }
  const blob = await response.blob();
  if (!blob.size) throw new Error('File dữ liệu học bị trống. Hãy thử lại.');
  const disposition = response.headers.get('Content-Disposition') || '';
  const filename = disposition.match(/filename="(BioVerse_Learning_[\d_]+\.xlsx)"/)?.[1]
    || `BioVerse_Learning_${new Date().toISOString().slice(0, 10)}.xlsx`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
}
