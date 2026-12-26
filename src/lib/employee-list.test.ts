import { describe, expect, it } from 'vitest';
import { EMPLOYEE_SORT_KEYS, employeeListSort } from './employee-list';

describe('employeeListSort', () => {
  it('asks the server to sort the column the user sorted, by the name the server uses', () => {
    expect(employeeListSort([{ id: 'department', desc: false }])).toEqual({ sort_by: 'department_name', sort_order: 'asc' });
    expect(employeeListSort([{ id: 'name', desc: true }])).toEqual({ sort_by: 'name', sort_order: 'desc' });
  });

  it('asks for no sort when nothing is sorted, so the list keeps its own order', () => {
    expect(employeeListSort([])).toEqual({});
    expect(employeeListSort(undefined)).toEqual({});
  });

  it('ignores a column the server cannot sort', () => {
    expect(employeeListSort([{ id: 'role', desc: false }])).toEqual({});
    expect(employeeListSort([{ id: 'phone', desc: true }])).toEqual({});
    expect(Object.keys(EMPLOYEE_SORT_KEYS)).not.toContain('role');
  });
});
