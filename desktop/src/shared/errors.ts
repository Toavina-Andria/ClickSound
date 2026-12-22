/** Codes d'erreur stables, partagés entre le main et l'interface. */
export type ErrorCode =
  | 'VALIDATION'
  | 'DOUBLON'
  | 'INTROUVABLE'
  | 'ILLISIBLE'
  | 'STOCKAGE'
  | 'FORMAT'
  | 'ANNULATION';

/** Erreur applicative explicite, traduite ensuite en message français. */
export class AppError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string, options?: { readonly cause?: unknown }) {
    super(message, options);
    this.name = 'AppError';
    this.code = code;
  }
}

/** Forme sérialisée d'une erreur envoyée au renderer via IPC. */
export interface SerializedError {
  readonly __clicksoundError: true;
  readonly code: ErrorCode;
  readonly message: string;
}

/** Convertit toute valeur inattendue en erreur sérialisable. */
export function serializeError(valeur: unknown): SerializedError {
  if (valeur instanceof AppError) {
    return {
      __clicksoundError: true,
      code: valeur.code,
      message: valeur.message
    };
  }

  return {
    __clicksoundError: true,
    code: 'STOCKAGE',
    message: texteErreurInattendue(valeur)
  };
}

/** Reconstruit une AppError côté renderer à partir de la forme sérialisée. */
export function deserializeError(valeur: unknown): AppError {
  if (estErreurSerialisee(valeur)) {
    return new AppError(valeur.code, valeur.message);
  }

  if (valeur instanceof Error) {
    return new AppError('STOCKAGE', valeur.message);
  }

  return new AppError('STOCKAGE', texteErreurInattendue(valeur));
}

function estErreurSerialisee(valeur: unknown): valeur is SerializedError {
  return (
    typeof valeur === 'object' &&
    valeur !== null &&
    '__clicksoundError' in valeur &&
    (valeur as { __clicksoundError?: unknown }).__clicksoundError === true
  );
}

function texteErreurInattendue(valeur: unknown): string {
  if (valeur instanceof Error && valeur.message.length > 0) {
    return valeur.message;
  }

  return "Une erreur inattendue s'est produite. Les détails sont dans le journal local.";
}
