import { normalizeEducationLevel } from '../utils/education';

export interface VolunteerImportRow {
  name?: unknown;
  city?: unknown;
  gender?: unknown;
  age?: unknown;
  education?: unknown;
}

export interface NormalizedVolunteerImportRow {
  name: string;
  city: string;
  gender: string;
  age: number;
  education: string;
}

export interface VolunteerImportRowError {
  index: number;
  message: string;
}

export function normalizeVolunteerImportRows(rows: VolunteerImportRow[]) {
  const normalized: NormalizedVolunteerImportRow[] = [];
  const errors: VolunteerImportRowError[] = [];

  rows.forEach((row, index) => {
    const name = typeof row.name === 'string' ? row.name.trim() : '';
    const city = typeof row.city === 'string' ? row.city.trim() : '';
    const gender = typeof row.gender === 'string' ? row.gender.trim() : '';
    const age = Number(row.age);

    if (!name) {
      errors.push({ index, message: 'İsim zorunludur.' });
      return;
    }
    if (!city) {
      errors.push({ index, message: 'Şehir zorunludur.' });
      return;
    }
    if (!gender) {
      errors.push({ index, message: 'Cinsiyet zorunludur.' });
      return;
    }
    if (!Number.isInteger(age) || age < 1 || age > 120) {
      errors.push({ index, message: 'Yaş 1-120 arasında tam sayı olmalıdır.' });
      return;
    }

    normalized.push({
      name,
      city,
      gender,
      age,
      education: normalizeEducationLevel(row.education),
    });
  });

  return { rows: normalized, errors };
}
