import { ConfigService } from '@nestjs/config';
import { readFileSync } from 'fs';
import nodemailer from 'nodemailer';

/** Deliver a public-site message from the mailbox that owns its destination. */
export async function sendPublicSmtpMail(
  config: ConfigService,
  mail: {
    from: string;
    to: string;
    replyTo: string;
    subject: string;
    text: string;
  },
): Promise<void> {
  const host = config.get<string>('SMTP_HOST');
  const port = Number(config.get<string>('SMTP_PORT') ?? '587');
  const passwordFile = config.get<string>('SMTP_PASSWORD_FILE');
  const password =
    config.get<string>('SMTP_PASSWORD') ??
    config.get<string>('SMTP_PASS') ??
    (passwordFile ? readFileSync(passwordFile, 'utf8').trimEnd() : undefined);
  if (
    !host ||
    !password ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    throw new Error('SMTP configuration is incomplete');
  }
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user: mail.from, pass: password },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  try {
    await transport.sendMail({
      from: mail.from,
      to: mail.to,
      replyTo: mail.replyTo,
      subject: mail.subject,
      text: mail.text,
    });
  } finally {
    transport.close();
  }
}
