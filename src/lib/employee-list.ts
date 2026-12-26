import type { SortingState } from '@tanstack/react-table';
import { serverSortParams, type SortKeys } from './table-export';

/**
 * Columns of the Employees table the server sorts over the whole list (GET /employees
 * sort_by). ROLE and PHONE NO have their sort control off: the list has no role name to
 * sort by, and phone numbers were never sortable.
 */
export const EMPLOYEE_SORT_KEYS: SortKeys = {
  hcp_employee_id: 'hcp_employee_id',
  name: 'name',
  email: 'email',
  department: 'department_name',
  status: 'status_name',
};

/** The sort to request for the Employees list; nothing when no column is sorted (first name A-Z). */
export function employeeListSort(sorting: SortingState | undefined): { sort_by?: string; sort_order?: 'asc' | 'desc' } {
  const { sort_by, sort_dir } = serverSortParams(sorting, EMPLOYEE_SORT_KEYS);
  return sort_by ? { sort_by, sort_order: sort_dir ?? 'asc' } : {};
}
