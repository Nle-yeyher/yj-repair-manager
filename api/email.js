// ============================================
// YJ Repair Manager - Envío de correos (Resend)
// ============================================
// Usa la API REST de Resend directamente con fetch, sin librerías extra.
// Necesita las variables de entorno RESEND_API_KEY y (opcional) EMAIL_REMITENTE.

const RESEND_API_KEY = process.env.RESEND_API_KEY;
const REMITENTE = process.env.EMAIL_REMITENTE || 'YJ Repair Manager <onboarding@resend.dev>';

async function enviarCorreo({ destinatario, asunto, html }) {
  if (!RESEND_API_KEY) {
    console.warn('⚠️  RESEND_API_KEY no está configurada — no se envió el correo a', destinatario);
    return;
  }

  const respuesta = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: REMITENTE,
      to: [destinatario],
      subject: asunto,
      html,
    }),
  });

  if (!respuesta.ok) {
    const detalle = await respuesta.text();
    throw new Error(`Resend respondió ${respuesta.status}: ${detalle}`);
  }
}

module.exports = { enviarCorreo };
