import {
  Controller,
  ForbiddenException,
  Get,
  Param,
  Query,
} from '@nestjs/common';
import { PoliciesService } from '../common/policies/policies.service';
import { WidgetsService } from './widgets.service';
import { findWidget, WIDGET_REGISTRY } from './widget-registry';
import type { WidgetRangeDays } from './widgets.constants';

@Controller('widgets')
export class WidgetsController {
  constructor(
    private readonly widgetsService: WidgetsService,
    private readonly policies: PoliciesService,
  ) {}

  /** The catalog, minus widgets the caller's role can't read. */
  @Get('registry')
  async registry() {
    const allowed = new Set<string>();
    for (const capability of new Set(
      WIDGET_REGISTRY.map((w) => w.requires).filter(Boolean),
    )) {
      if (await this.canRead(capability)) allowed.add(capability!);
    }
    const readable = new Set(
      WIDGET_REGISTRY.filter((w) => !w.requires || allowed.has(w.requires)).map(
        (w) => w.key,
      ),
    );
    return this.widgetsService
      .listRegistry()
      .filter((entry) => readable.has(entry.key));
  }

  @Get(':key')
  async data(@Param('key') key: string, @Query('days') daysParam?: string) {
    // A widget carries the capability its data needs (profit, debtors, staff sales…). Unknown keys
    // fall through so the service answers with its usual WIDGET_NOT_FOUND.
    const required = findWidget(key)?.requires;
    if (required && !(await this.canRead(required))) {
      throw new ForbiddenException('Ask the owner for access');
    }
    // Left as `Number(...)` rather than a validated DTO — WidgetsService.getWidgetData rejects anything
    // outside WIDGET_RANGE_DAYS (including NaN from garbage input) with one consistent INVALID_RANGE error.
    const days =
      daysParam === undefined
        ? undefined
        : (Number(daysParam) as WidgetRangeDays);
    return this.widgetsService.getWidgetData(key, days);
  }

  /** Fails closed: a capability that can't be confirmed isn't granted. */
  private canRead(capability: string | undefined): Promise<boolean> {
    if (!capability) return Promise.resolve(true);
    return this.policies.actorCan(capability).catch(() => false);
  }
}
