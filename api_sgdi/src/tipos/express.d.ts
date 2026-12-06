declare global {
  namespace Express {
    interface Request {
      usuarioId?: string;
      usuarioEmail?: string;
      rawBody?: Buffer;
    }
  }
}

export {};
