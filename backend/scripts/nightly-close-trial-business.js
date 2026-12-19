#!/usr/bin/env node
/**
 * Seeds an isolated test business for the unattended Nightly Close trial (gate 16).
 *
 *   cd backend
 *   node scripts/nightly-close-trial-business.js --phone +923001234567 --email you@example.com \
 *     [--timezone Asia/Karachi] [--time 22:00] [--days-ahead 8] [--plan starter]
 *
 * - Creates one business marked as test data, with WhatsApp + email Nightly Close at --time.
 * - Its owner is the account with that phone AND email; a new login-less account is made when
 *   neither exists. It refuses when only one of them matches an account, so a message can
 *   never go to someone else's number or inbox.
 * - Seeds a few completed orders for the last 14 days and each of the next --days-ahead days,
 *   so every night of the trial has real figures to report.
 * - Prints the business id to put in NIGHTLY_CLOSE_ONLY_BUSINESS_IDS, which keeps the
 *   scheduled close off every real business during the trial.
 * - Puts the business on an active --plan (default starter) with no billing attached, because a
 *   trialing business may not send email, and gives it the default messaging spend cap. Nothing
 *   is charged: there is no Stripe subscription, and the business is marked as test data.
 * - Re-running reuses the trial business it made before (matched by its slug).
 */
try {
  require('dotenv').config();
} catch {
  /* env already provided by the host */
}
for (const p of ['../dist/prisma/resolve-database-url', '../dist/src/prisma/resolve-database-url']) {
  try {
    require(p).resolveDatabaseUrl();
    break;
  } catch {
    /* not built — DATABASE_URL is used as-is */
  }
}
const { randomBytes } = require('crypto');
const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : fallback;
}

const SLUG = 'nightly-close-trial-test-data';

async function main() {
  const phone = (arg('phone') || '').replace(/[\s-]/g, '');
  const email = (arg('email') || '').trim().toLowerCase();
  const timezone = arg('timezone', 'Asia/Karachi');
  const time = arg('time', '22:00');
  const daysAhead = Number(arg('days-ahead', '8'));
  const planKey = arg('plan', 'starter');
  if (!/^\+\d{8,15}$/.test(phone) || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    console.error('Usage: --phone +<country><number> --email <address> [--timezone Area/City] [--time HH:MM]');
    process.exit(2);
  }
  if (!/^\d{2}:\d{2}$/.test(time) || !Number.isInteger(daysAhead) || daysAhead < 0) {
    console.error('--time must be HH:MM and --days-ahead a whole number');
    process.exit(2);
  }
  new Intl.DateTimeFormat('en', { timeZone: timezone }); // throws on an unknown zone

  const prisma = new PrismaClient();
  try {
    const byPhone = await prisma.user.findUnique({ where: { phone } });
    const byEmail = await prisma.user.findUnique({ where: { email } });
    let owner;
    if (byPhone && byEmail && byPhone.id === byEmail.id) {
      owner = byPhone;
    } else if (!byPhone && !byEmail) {
      owner = await prisma.user.create({
        data: {
          name: 'Nightly Close Trial',
          phone,
          email,
          // No one can sign in with this: the password is random and never shown.
          passwordHash: await bcrypt.hash(randomBytes(32).toString('hex'), 12),
          hasPassword: false,
        },
      });
    } else {
      console.error(
        'That phone and email belong to different accounts (or only one exists). Refusing, so ' +
          'the trial cannot message anyone else. Use a phone and email of the same account, or two unused ones.',
      );
      process.exit(3);
    }

    let business = await prisma.business.findUnique({ where: { slug: SLUG } });
    if (!business) {
      business = await prisma.business.create({
        data: {
          name: 'Nightly Close Trial (test data)',
          slug: SLUG,
          timezone,
          nightlyCloseTime: time,
          nightlyCloseConfig: { channels: ['whatsapp', 'email'] },
        },
      });
    } else {
      business = await prisma.business.update({
        where: { id: business.id },
        data: {
          timezone,
          nightlyCloseTime: time,
          nightlyCloseConfig: { channels: ['whatsapp', 'email'] },
        },
      });
    }
    const existingOwner = await prisma.businessUser.findFirst({
      where: { businessId: business.id, role: 'owner' },
    });
    if (existingOwner && existingOwner.userId !== owner.id) {
      console.error('The trial business already has a different owner. Refusing to change it.');
      process.exit(3);
    }
    if (!existingOwner) {
      await prisma.businessUser.create({
        data: { businessId: business.id, userId: owner.id, role: 'owner' },
      });
    }

    const last = await prisma.order.findFirst({
      where: { businessId: business.id },
      orderBy: { orderNo: 'desc' },
      select: { orderNo: true },
    });
    let orderNo = (last?.orderNo ?? 0) + 1;
    const seeded = await prisma.order.count({ where: { businessId: business.id } });
    if (seeded === 0) {
      const day = 24 * 3600 * 1000;
      const rows = [];
      for (let offset = -14; offset <= daysAhead; offset++) {
        const count = 2 + ((offset + 20) % 3);
        for (let k = 0; k < count; k++) {
          rows.push({
            businessId: business.id,
            orderNo: orderNo++,
            orderType: 'counter',
            status: 'completed',
            total: 450 + ((offset * 37 + k * 113 + 1000) % 900),
            // Mid-afternoon local time is safely inside the local day in any zone.
            createdAt: new Date(Date.now() + offset * day - ((Date.now() % day) - 10 * 3600 * 1000)),
          });
        }
      }
      await prisma.order.createMany({ data: rows });
      console.log(`Seeded ${rows.length} test orders.`);
    }

    const plan = await prisma.plan.findUnique({ where: { key: planKey } });
    if (!plan || planKey === 'trial') {
      console.error(`--plan must be a paid plan key (starter, growth, ...); got ${planKey}`);
      process.exit(2);
    }
    const now = new Date();
    const periodEnd = new Date(now.getTime() + 31 * 24 * 3600 * 1000);
    await prisma.subscription.upsert({
      where: { businessId: business.id },
      create: {
        businessId: business.id,
        planId: plan.id,
        status: 'active',
        periodStart: now,
        periodEnd,
        trialRemindersSent: [],
      },
      update: { planId: plan.id, status: 'active', periodStart: now, periodEnd, trialEndsAt: null },
    });
    await prisma.usageSpendCap.upsert({
      where: { businessId_capGroup: { businessId: business.id, capGroup: 'messaging' } },
      create: { businessId: business.id, capGroup: 'messaging', capUsd: 10 },
      update: {},
    });
    console.log(`Plan: ${plan.key} (active, no billing attached).`);

    console.log(`Trial business id: ${business.id}`);
    console.log(`Set NIGHTLY_CLOSE_ONLY_BUSINESS_IDS=${business.id} before the trial starts.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
