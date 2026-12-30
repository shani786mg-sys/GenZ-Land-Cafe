import { PageIntro } from "@/components/ui/page-intro";

export interface LegalSection {
  heading: string;
  body: string[];
}

export function LegalPage({ title, sections }: { title: string; sections: LegalSection[] }) {
  return (
    <>
      <PageIntro title={title} />
      <div className="wrap space-y-9 pb-20">
        {sections.map((section) => (
          <section key={section.heading} className="max-w-[68ch]">
            <h2 className="text-xl font-bold">{section.heading}</h2>
            {section.body.map((paragraph) => (
              <p key={paragraph} className="mt-2 text-muted">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}
