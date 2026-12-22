// AG's product is "SlabSmith". Stage keys such as `slab_smith_request` or
// `slabsmith` turn into "Slab Smith Request" / "Slabsmith" when humanised;
// this puts the right name back. "Request" is dropped: the stage is shown
// simply as "SlabSmith".
const SLABSMITH_PATTERN = /\bslab[\s_-]*smith(?:[\s_-]+request)?\b/gi;

export const withSlabSmithName = (label: string): string =>
  label.replace(SLABSMITH_PATTERN, 'SlabSmith');
