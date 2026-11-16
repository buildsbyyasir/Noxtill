/**
 * <JsonLd data={...} /> — renders one JSON-LD script tag.
 * Drop-in: components/seo/JsonLd.tsx
 */
export default function JsonLd({ data }: { data: unknown }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
