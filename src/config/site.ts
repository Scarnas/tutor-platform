/**
 * Facts about the business that appear on the site and on receipts. Every value is null until
 * the real one is known: the UI then says the detail is not published yet rather than showing
 * an invented one.
 */
export const site: {
  legalEntity: {
    name: string | null;
    companyCode: string | null;
    vatCode: string | null;
    address: string | null;
  };
  /** A public contact address. The contact form works without it. */
  contactEmail: string | null;
  contactPhone: string | null;
} = {
  legalEntity: { name: null, companyCode: null, vatCode: null, address: null },
  contactEmail: "info@tutorbase.example",
  contactPhone: null,
};
