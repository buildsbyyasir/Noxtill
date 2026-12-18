import { HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AiInfraService } from '../ai/ai-infra.service';
import { AppException } from '../common/filters/app.exception';
import { AiMapBusinessTypeDto } from './dto/ai-map-business-type.dto';

const OTHER_CATEGORY_KEY = 'other';

function slugify(label: string): string {
  return label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Business type search + AI mapping (BE-069). `aiMap` first asks Claude to
 * match the free-text description against an EXISTING type (cheap, no new
 * row); only when nothing fits does it synthesize a new BusinessType,
 * always flagged `aiGenerated: true` so these are distinguishable from the
 * curated seed set in reporting/moderation later.
 */
@Injectable()
export class BusinessTypesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly aiInfra: AiInfraService,
  ) {}

  async search(query?: string) {
    if (!query) {
      return this.prisma.businessType.findMany({ orderBy: { label: 'asc' } });
    }
    return this.prisma.businessType.findMany({
      where: { label: { contains: query } },
      orderBy: { label: 'asc' },
    });
  }

  async aiMap(dto: AiMapBusinessTypeDto) {
    const existing = await this.prisma.businessType.findMany({
      select: { key: true, label: true },
    });

    const instructions = [
      'A new business described itself in the description block. The existing_types block lists the existing business types.',
      "If one of these existing types is a good fit, reply with EXACTLY that type's key and nothing else.",
      'If none fit, reply with EXACTLY: NEW: <a short 2-4 word label for this business type>.',
    ].join('\n\n');

    // No businessId: this runs pre-signup, before a business exists to rate-limit/cost-cap against
    // (the controller limits it per IP). The description is typed by an anonymous visitor, so it
    // reaches the model only as quoted data, and a new label must look like a plain type name.
    let response: string;
    try {
      response = (
        await this.aiInfra.completeWithData(
          undefined,
          'business_type_map',
          instructions,
          {
            description: dto.description,
            existing_types: existing.map((t) => ({
              key: t.key,
              label: t.label,
            })),
          },
          { temperature: 0, maxTokens: 40 },
        )
      ).trim();
    } catch (error) {
      if (error instanceof AppException) {
        throw error;
      }
      throw new AppException(
        'AI_UNAVAILABLE',
        'The AI assistant is not available right now — please try again later.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const existingMatch = existing.find((t) => t.key === response);
    if (existingMatch) {
      return this.prisma.businessType.findUniqueOrThrow({
        where: { key: existingMatch.key },
      });
    }

    const newLabel = response.startsWith('NEW:')
      ? response.slice(4).trim()
      : response;
    if (!isPlainBusinessTypeLabel(newLabel)) {
      throw new AppException(
        'BUSINESS_TYPE_NOT_MAPPED',
        'We could not match that description to a business type. Pick the closest type from the list.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    const key = slugify(newLabel) || `ai_type_${Date.now()}`;

    const otherCategory = await this.prisma.businessCategory.upsert({
      where: { key: OTHER_CATEGORY_KEY },
      create: { key: OTHER_CATEGORY_KEY, name: 'Other' },
      update: {},
    });

    return this.prisma.businessType.upsert({
      where: { key },
      create: {
        key,
        label: newLabel,
        aiGenerated: true,
        categoryId: otherCategory.id,
      },
      update: {},
    });
  }
}

/**
 * An AI-suggested label is stored in the shared type list every new sign-up sees, so it must read
 * as a short plain name: 1-4 words of letters, with spaces, '&', '-' or apostrophes, 40 characters
 * at most. Anything else (links, sentences, instructions) is refused.
 */
export function isPlainBusinessTypeLabel(label: string): boolean {
  if (label.length < 2 || label.length > 40) return false;
  if (!/^\p{L}[\p{L} &'-]*$/u.test(label)) return false;
  return label.split(/\s+/).filter(Boolean).length <= 4;
}
