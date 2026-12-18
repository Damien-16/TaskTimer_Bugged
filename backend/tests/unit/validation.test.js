import { describe, it, expect } from 'vitest';
import { validateTaskPayload } from '../../src/utils/validation.js';

describe('Tests unitaires — validateTaskPayload (CR-2 / Contrat API)', () => {
  describe('TC-01 — Payloads valides', () => {
    it('accepte une tâche complète valide (priorité medium)', () => {
      const result = validateTaskPayload({
        title: 'Tâche 1',
        priority: 'medium',
        description: 'Desc',
      });

      expect(result).toMatchObject({ ok: true });
    });

    it.each(['low', 'medium', 'high'])(
      'accepte la priorité valide "%s"',
      (priority) => {
        const result = validateTaskPayload({
          title: 'Tâche priorité',
          priority,
          description: '',
        });

        expect(result).toMatchObject({ ok: true });
      }
    );

    it('accepte une tâche sans propriété description (facultative)', () => {
      const result = validateTaskPayload({
        title: 'Sans description',
        priority: 'low',
      });

      expect(result).toMatchObject({ ok: true });
    });

    it('accepte un titre entouré d’espaces s’il contient au moins un caractère utile', () => {
      const result = validateTaskPayload({
        title: '   Titre valide   ',
        priority: 'high',
      });

      expect(result).toMatchObject({ ok: true });
    });
  });

  describe('TC-02 — Payloads invalides et limites', () => {
    it.each([
      ['titre vide', { title: '', priority: 'medium' }],
      ['titre uniquement espaces', { title: '   ', priority: 'medium' }],
      ['titre manquant', { priority: 'medium' }],
      ['titre non-chaîne (nombre)', { title: 123, priority: 'medium' }],
      ['titre non-chaîne (objet)', { title: { $ne: '' }, priority: 'medium' }],
    ])('rejette un %s', (_label, payload) => {
      const result = validateTaskPayload(payload);

      expect(result).toMatchObject({ ok: false });
      expect(typeof result.error).toBe('string');
      expect(result.error.length).toBeGreaterThan(0);
    });

    it.each([
      ['priorité absente', { title: 'Tâche' }],
      ['priorité hors liste ("urgent")', { title: 'Tâche', priority: 'urgent' }],
      ['priorité vide', { title: 'Tâche', priority: '' }],
      ['priorité numérique (1)', { title: 'Tâche', priority: 1 }],
      ['priorité null', { title: 'Tâche', priority: null }],
    ])('rejette une %s', (_label, payload) => {
      const result = validateTaskPayload(payload);

      expect(result).toMatchObject({ ok: false });
      expect(typeof result.error).toBe('string');
      expect(result.error.length).toBeGreaterThan(0);
    });

    it.each([
      ['description numérique', { title: 'Tâche', priority: 'low', description: 42 }],
      ['description objet', { title: 'Tâche', priority: 'low', description: {} }],
      ['description null', { title: 'Tâche', priority: 'low', description: null }],
    ])('rejette une %s', (_label, payload) => {
      const result = validateTaskPayload(payload);

      expect(result).toMatchObject({ ok: false });
      expect(typeof result.error).toBe('string');
    });

    it.each([null, undefined, 'texte', [], 123])(
      'rejette un payload global non-objet (%s)',
      (payload) => {
        const result = validateTaskPayload(payload);

        expect(result).toMatchObject({ ok: false });
        expect(typeof result.error).toBe('string');
      }
    );
  });
});
