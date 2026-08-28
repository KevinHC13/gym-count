import { messageForError } from '../errors';

/** Muestra un error de dominio en español. Los errores dicen qué pasó y qué hacer, en
 * una frase y sin disculparse. Ver documento 05 §7. */
export const ErrorText = ({ error }: { error: unknown }) =>
  error === null || error === undefined ? null : (
    <p className="error-text" role="alert">
      {messageForError(error)}
    </p>
  );
