export const VALID_PRIORITIES = ['low', 'medium', 'high'];

export function validateTaskPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, error: 'Le corps de la requête doit être un objet JSON valide' };
  }

  if (typeof payload.title !== 'string' || payload.title.trim().length === 0) {
    return { ok: false, error: 'Le titre est obligatoire et ne peut pas être vide' };
  }

  if (typeof payload.priority !== 'string' || !VALID_PRIORITIES.includes(payload.priority)) {
    return { ok: false, error: 'La priorité doit valoir low, medium ou high' };
  }

  if (payload.description !== undefined && typeof payload.description !== 'string') {
    return { ok: false, error: 'La description doit être une chaîne de caractères' };
  }

  return {
    ok: true,
    data: {
      title: payload.title.trim(),
      priority: payload.priority,
      description: payload.description ?? '',
    },
  };
}
