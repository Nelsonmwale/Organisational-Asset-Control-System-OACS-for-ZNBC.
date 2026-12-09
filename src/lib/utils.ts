import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(date: string | Date): string {
  return new Date(date).toLocaleDateString('en-ZM', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatDateTime(date: string | Date): string {
  return new Date(date).toLocaleString('en-ZM', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function generateRequestNumber(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  return `REQ-${year}${month}-${random}`;
}

export function getStatusColor(status: string): string {
  const colors: Record<string, string> = {
    'Available': 'bg-green-100 text-green-800',
    'Reserved': 'bg-blue-100 text-blue-800',
    'Under Assessment': 'bg-yellow-100 text-yellow-800',
    'Issued': 'bg-purple-100 text-purple-800',
    'Return Processing': 'bg-orange-100 text-orange-800',
    'Maintenance': 'bg-red-100 text-red-800',
    'Under Investigation': 'bg-amber-100 text-amber-800',
    'Lost': 'bg-gray-100 text-gray-800',
    'Retired': 'bg-gray-200 text-gray-600',
    'Pending verification': 'bg-cyan-100 text-cyan-800',
    // Request statuses
    'Submitted': 'bg-blue-100 text-blue-800',
    'Awaiting Giving Officer': 'bg-indigo-100 text-indigo-800',
    'Awaiting ICT Confirmation': 'bg-yellow-100 text-yellow-800',
    'ICT Approved': 'bg-green-100 text-green-800',
    'ICT Denied': 'bg-red-100 text-red-800',
    'Awaiting ICT': 'bg-cyan-100 text-cyan-800',
    'Assessment in Progress': 'bg-yellow-100 text-yellow-800',
    'Awaiting Approval': 'bg-orange-100 text-orange-800',
    'Approved': 'bg-green-100 text-green-800',
    'Awaiting Collection': 'bg-teal-100 text-teal-800',
    'ICT Return Cleared': 'bg-emerald-100 text-emerald-800',
    'ICT Return Flagged': 'bg-amber-100 text-amber-800',
    'Completed': 'bg-green-100 text-green-800',
    'Done': 'bg-green-100 text-green-800',
    'Rejected': 'bg-red-100 text-red-800',
    'Correction Requested': 'bg-amber-100 text-amber-800',
    'Cancelled': 'bg-gray-100 text-gray-800',
    'Expired': 'bg-gray-200 text-gray-600',
    // Assessment
    'Pass': 'bg-green-100 text-green-800',
    'Fail': 'bg-red-100 text-red-800',
    'Requires further investigation': 'bg-amber-100 text-amber-800',
    // General
    'Good': 'bg-green-100 text-green-800',
    'Faulty': 'bg-red-100 text-red-800',
    'N/A': 'bg-gray-100 text-gray-500',
  };
  return colors[status] || 'bg-gray-100 text-gray-800';
}

