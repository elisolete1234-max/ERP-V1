import nodemailer from "nodemailer";

export async function sendPasswordResetEmail(input: {
  to: string;
  resetUrl: string;
  expiresMinutes: number;
  invitationRole?: string;
}) {
  const {
    SMTP_HOST: host,
    SMTP_FROM: from,
    SMTP_USER: user,
    SMTP_PASS: pass,
  } = process.env;
  const port = Number(process.env.SMTP_PORT || 587);
  if (process.env.ELI_TEST_DATABASE === "1" && !host) return;
  if (!host || !from) {
    if (process.env.NODE_ENV === "production")
      throw new Error("SMTP sin configurar");
    console.info("[Eli Print 3D] Recuperación local", input.resetUrl);
    return;
  }
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+$/.test(input.to) || !!user !== !!pass)
    throw new Error("Datos de correo incorrectos");
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: true,
    auth: user ? { user, pass } : undefined,
    connectionTimeout: 8000,
    socketTimeout: 15000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  const notice =
    "El enlace caduca en " +
    input.expiresMinutes +
    " minutos y es de un solo uso. Si no solicitaste el cambio, ignora este correo.";
  const title = input.invitationRole ? "Activar acceso · " + input.invitationRole : "Restablecer contraseña";
  await transport.sendMail({
    from,
    to: input.to,
    subject: "Eli Print 3D · " + title,
    text:
      "Eli Print 3D\n" + title + ": " + input.resetUrl + "\n" + notice,
    html:
      '<h2>Eli Print 3D</h2><p><a href="' +
      input.resetUrl +
      '">' + title + '</a></p><p>' +
      notice +
      "</p>",
  });
}
