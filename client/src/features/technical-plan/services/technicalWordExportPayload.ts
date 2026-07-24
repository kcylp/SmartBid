import type { OutlineItem } from '../../../shared/types';
import type { ExportFormatConfig } from '../../../shared/types/exportFormat';

export interface TechnicalExportMaterial {
  id: string;
  name: string;
  role: string;
  content: string;
}

export interface TechnicalWordExportInput {
  requestId: string;
  projectId: string;
  companyId?: string;
  projectName: string;
  documentTitle: string;
  tenderNumber: string;
  bidder: string;
  documentDate: string;
  confidentiality: string;
  includeToc: boolean;
  outline: OutlineItem[];
  exportFormat: ExportFormatConfig | null;
  materials: TechnicalExportMaterial[];
  preflightOverride?: boolean;
}

export function buildTechnicalWordExportPayload(input: TechnicalWordExportInput) {
  const projectName = input.projectName.trim();
  const documentTitle = input.documentTitle.trim();
  const companyId = input.companyId?.trim();

  return {
    requestId: input.requestId,
    ...(companyId ? { company_id: companyId } : {}),
    project_id: input.projectId.trim(),
    document_kind: 'technical' as const,
    project_name: projectName,
    document_title: documentTitle,
    cover: {
      title: documentTitle,
      project_name: projectName,
      tender_number: input.tenderNumber.trim(),
      bidder: input.bidder.trim(),
      date: input.documentDate.trim(),
      confidentiality: input.confidentiality.trim(),
    },
    include_toc: input.includeToc,
    include_ai_disclaimer: false,
    outline: input.outline,
    export_format: input.exportFormat,
    materials: input.materials,
    preflight_override: input.preflightOverride === true,
  };
}
