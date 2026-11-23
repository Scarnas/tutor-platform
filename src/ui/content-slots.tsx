import type { PageContent } from "@/content/page-content";

/**
 * Renders the optional body sections and FAQ of a page-content entry. With an empty entry it
 * renders nothing, so data-driven pages work before any copy exists.
 */
export function ContentSlots({ content, faqTitle }: { content: PageContent; faqTitle: string }) {
  const sections = content.sections ?? [];
  const faq = content.faq ?? [];
  if (sections.length === 0 && faq.length === 0) return null;

  return (
    <div className="max-w-measure border-line mt-16 border-t pt-12">
      {sections.map((section) => (
        <section key={section.heading} className="mb-12">
          <h2 className="text-2xl">{section.heading}</h2>
          {section.paragraphs.map((paragraph) => (
            <p key={paragraph} className="mt-4">
              {paragraph}
            </p>
          ))}
        </section>
      ))}
      {faq.length > 0 ? (
        <section>
          <h2 className="text-2xl">{faqTitle}</h2>
          <dl className="mt-4">
            {faq.map((item) => (
              <div key={item.question} className="mt-6">
                <dt className="font-semibold">{item.question}</dt>
                <dd className="text-ink-soft mt-2">{item.answer}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
    </div>
  );
}
