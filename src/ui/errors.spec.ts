import { describe, it, expect } from 'vitest';
import { DomainError } from '@/domain/errors';
import { messageForError } from './errors';

describe('messageForError', () => {
  it('traduce cada código de dominio a español', () => {
    expect(messageForError(new DomainError('SESION_ACTIVA_EXISTENTE'))).toBe(
      'Ya tienes una sesión en curso. Termínala o abandónala primero',
    );
    expect(messageForError(new DomainError('NOMBRE_DUPLICADO'))).toBe(
      'Ya existe algo con ese nombre',
    );
  });

  it('distingue el ejercicio bloqueado por una rutina del que tiene historial', () => {
    expect(
      messageForError(new DomainError('EJERCICIO_CON_HISTORIAL', { reason: 'historial' })),
    ).toContain('historial');
    expect(messageForError(new DomainError('EJERCICIO_CON_HISTORIAL', { reason: 'rutina' }))).toBe(
      'Este ejercicio está en una rutina. Quítalo de ahí o archívalo',
    );
  });

  it('nunca muestra el mensaje crudo de un error cualquiera', () => {
    const message = messageForError(new Error('TypeError: undefined is not a function'));
    expect(message).toBe('No se pudo completar la acción. Reintenta');
    expect(message).not.toContain('undefined');
  });
});
