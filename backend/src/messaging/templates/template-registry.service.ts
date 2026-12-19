import { Injectable } from '@nestjs/common';
import { TEMPLATE_REGISTRY } from './template-registry.data';
import { RenderedTemplate, TemplateDefinition } from './template.types';

const DEFAULT_LOCALE = 'en';

/** `{{var}}` substitution shared between registry-rendered text and a business's own custom
 * message text (UPD-BE-092 fix-it) — the same variable syntax works either way. */
export function substituteTemplateVariables(
  text: string,
  variables: Record<string, string>,
): string {
  return text.replace(
    /\{\{(\w+)\}\}/g,
    (_match, name: string) => variables[name] ?? '',
  );
}

/**
 * WhatsApp's Cloud API rejects a template body parameter that is empty, or that contains a
 * newline, a tab or more than four consecutive spaces (error 132000/131008). Normalise one value
 * so a pre-approved template send carries the real figure instead of failing outright.
 */
export function toWhatsappTemplateParam(value: string | undefined): string {
  const flat = (value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim();
  return flat.length > 0 ? flat : '-';
}

/**
 * Template registry keyed by (template_key, locale) — BE-020. Backs the send
 * gate's "template exists" check and renders the final message body.
 */
@Injectable()
export class TemplateRegistryService {
  get(templateKey: string): TemplateDefinition | undefined {
    return TEMPLATE_REGISTRY[templateKey];
  }

  /** True if the key exists for the exact locale or has an `en` fallback. */
  exists(templateKey: string, locale: string): boolean {
    const def = this.get(templateKey);
    return !!def && !!(def.locales[locale] ?? def.locales[DEFAULT_LOCALE]);
  }

  /**
   * The `{{var}}` names of a template's copy, in the order they appear — the positional order a
   * pre-approved WhatsApp template's `{{1}}..{{n}}` body parameters must be sent in. Empty when
   * the template is unknown or has no variables.
   */
  variableOrder(templateKey: string, locale: string): string[] {
    const def = this.get(templateKey);
    const body = def?.locales[locale] ?? def?.locales[DEFAULT_LOCALE];
    if (!body) return [];
    return [...body.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);
  }

  render(
    templateKey: string,
    locale: string,
    variables: Record<string, string>,
  ): RenderedTemplate {
    const def = this.get(templateKey);
    if (!def) {
      throw new Error(`Unknown template key: ${templateKey}`);
    }

    const resolvedLocale = def.locales[locale] ? locale : DEFAULT_LOCALE;
    const body = def.locales[resolvedLocale];
    if (!body) {
      throw new Error(
        `No "${resolvedLocale}" (or "${DEFAULT_LOCALE}") copy for template: ${templateKey}`,
      );
    }

    return {
      text: substituteTemplateVariables(body, variables),
      category: def.category,
      locale: resolvedLocale,
    };
  }
}
