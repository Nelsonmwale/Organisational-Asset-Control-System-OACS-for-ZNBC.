import type { Asset, PreventativeChecklistItem, PreventativeMaintenanceForm } from '../types';

export const PREVENTATIVE_CHECKLIST_TEMPLATE: Omit<PreventativeChecklistItem, 'checked'>[] = [
  // A. System Cleanup
  { id: 'a1_1', section: 'A. System Cleanup', subsection: '1. Disk Cleanup', label: 'Run Disk Cleanup tool and remove unnecessary files.' },
  { id: 'a1_2', section: 'A. System Cleanup', subsection: '1. Disk Cleanup', label: 'Delete temporary files, recycle bin contents, and cache.' },
  { id: 'a2_1', section: 'A. System Cleanup', subsection: '2. File Management', label: 'Remove large, unused files in Downloads or Documents.' },
  { id: 'a2_2', section: 'A. System Cleanup', subsection: '2. File Management', label: 'Archive or back up old files to external storage.' },

  // B. Software Management
  { id: 'b1_1', section: 'B. Software Management', subsection: '1. Uninstall Unused Programs', label: 'Identify and remove software no longer in use.' },
  { id: 'b2_1', section: 'B. Software Management', subsection: '2. Update Software', label: 'Ensure Windows OS is up-to-date.' },
  { id: 'b2_2', section: 'B. Software Management', subsection: '2. Update Software', label: 'Update installed programs and critical drivers.' },

  // C. System Performance Optimization
  { id: 'c1_1', section: 'C. System Performance Optimization', subsection: '1. Startup Management', label: 'Disable unnecessary startup applications using Task Manager.' },
  { id: 'c2_1', section: 'C. System Performance Optimization', subsection: '2. Visual Effects', label: 'Adjust visual settings for optimal performance (Control Panel > Performance Settings).' },
  { id: 'c3_1', section: 'C. System Performance Optimization', subsection: '3. Power Settings', label: 'Set to High Performance mode (Control Panel > Power Options).' },

  // D. Security and Malware Protection
  { id: 'd1_1', section: 'D. Security and Malware Protection', subsection: '1. Run Full System Scan', label: 'Use Windows Defender or third-party antivirus to scan for malware and viruses.' },
  { id: 'd2_1', section: 'D. Security and Malware Protection', subsection: '2. Browser Maintenance', label: 'Remove unwanted extensions.' },
  { id: 'd2_2', section: 'D. Security and Malware Protection', subsection: '2. Browser Maintenance', label: 'Clear browser cache and cookies.' },

  // E. Disk and File System Maintenance
  { id: 'e1_1', section: 'E. Disk and File System Maintenance', subsection: '1. Defragment or Optimize Drives', label: 'Defragment HDDs (if applicable).' },
  { id: 'e1_2', section: 'E. Disk and File System Maintenance', subsection: '1. Defragment or Optimize Drives', label: 'Optimize SSDs.' },
  { id: 'e2_1', section: 'E. Disk and File System Maintenance', subsection: '2. Check Disk Health', label: 'Run CHKDSK to repair file system errors (chkdsk /f /r).' },

  // F. Physical Maintenance
  { id: 'f1_1', section: 'F. Physical Maintenance', subsection: '1. Clean External Components', label: 'Dust off the computer casing, fans, and vents.' },
  { id: 'f1_2', section: 'F. Physical Maintenance', subsection: '1. Clean External Components', label: 'Ensure proper airflow to prevent overheating.' },
  { id: 'f2_1', section: 'F. Physical Maintenance', subsection: '2. Inspect Hardware', label: 'Check for loose cables or connections.' },
  { id: 'f2_2', section: 'F. Physical Maintenance', subsection: '2. Inspect Hardware', label: 'Ensure cooling systems (fans, heat sinks) are functioning properly.' },

  // G. Data Backup
  { id: 'g1_1', section: 'G. Data Backup', subsection: '1. Perform Backup', label: 'Backup critical data to external drives or cloud storage.' },
  { id: 'g2_1', section: 'G. Data Backup', subsection: '2. Test Backup Integrity', label: 'Verify that the backup files are accessible and complete.' },
];

export function addSixMonthsIso(fromDate = new Date()): string {
  const d = new Date(fromDate);
  d.setMonth(d.getMonth() + 6);
  return d.toISOString().slice(0, 10);
}

export function createInitialPreventativeForm(
  asset?: Asset | null,
  performedBy = '',
  lastMaintenanceDate?: string
): PreventativeMaintenanceForm {
  const today = new Date().toISOString().slice(0, 10);
  return {
    general: {
      device_name_id: asset ? `${asset.asset_tag}${asset.tag_number ? ` (${asset.tag_number})` : ''}` : '',
      owner_user: asset?.owner_department?.name ?? '',
      operating_system: 'Windows 11 Pro',
      last_maintenance_date: lastMaintenanceDate ? lastMaintenanceDate.slice(0, 10) : today,
      next_maintenance_date: addSixMonthsIso(),
      device_model_id: asset ? `${asset.manufacturer} ${asset.model} (${asset.serial_number})` : '',
      device_ram_size: '',
    },
    checklist: PREVENTATIVE_CHECKLIST_TEMPLATE.map((item) => ({ ...item, checked: false })),
    chkdsk_result: '',
    performance: {
      pre_boot_time: '',
      pre_responsiveness: '',
      pre_parameter: '',
      post_boot_time: '',
      post_responsiveness: '',
      post_parameter: '',
      issues_identified: '',
      recommendations: '',
    },
    additional_notes: '',
    signoff: {
      performed_by: performedBy,
      performed_date: today,
      performed_signature: performedBy,
      owner_signed: '',
      owner_date: today,
      owner_signature: '',
      supervisor: '',
      supervisor_date: today,
      supervisor_signature: '',
    },
  };
}
