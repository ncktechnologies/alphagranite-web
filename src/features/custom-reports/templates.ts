import type { ReportTemplate } from './types';

/** The starting points under the report they come from, in the order the API gives them. */
export function templateGroups(templates: ReportTemplate[], search = ''): { report: string; path: string; templates: ReportTemplate[] }[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const groups = new Map<string, { report: string; path: string; templates: ReportTemplate[] }>();
  for (const template of templates) {
    const text = `${template.report} ${template.name} ${template.description}`.toLowerCase();
    if (!words.every((word) => text.includes(word))) continue;
    const group = groups.get(template.report) ?? { report: template.report, path: template.path, templates: [] };
    group.templates.push(template);
    groups.set(template.report, group);
  }
  return [...groups.values()];
}
