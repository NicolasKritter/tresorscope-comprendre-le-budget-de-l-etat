/** Parser for the DREES "Comptes de la protection sociale" CSV (`,`-separated, amounts in M€). Pure — see `core-csv-parser.ts`. */

import type {ParsedCsvResult} from '../../../shared/domain/models/dataset';
import type {SocialProtectionRow} from '../../../shared/domain/models/social-protection';
import {
  csvFailure,
  findColumnIndex,
  isValidCsvYear,
  parseCsvNumeric,
  sortedDetectedYears,
  type CsvFileParser,
  type CsvParseContext
} from './core-csv-parser';

export function isProtectionSocialeHeader(header: readonly string[]): boolean {
  return (
    header.some((h) => h === 'ps_niveau' || h === 'ps_code') &&
    header.some((h) => h === 'si_niveau' || h === 'si_code') &&
    header.some((h) => h === 'val')
  );
}

export function parseProtectionSocialeCsv({rows, header}: CsvParseContext): ParsedCsvResult {
  const colYear = findColumnIndex(header, ['annee', 'exercice']);
  const colPsLevel = findColumnIndex(header, ['ps_niveau']);
  const colPsCode = findColumnIndex(header, ['ps_code']);
  const colPsLib = findColumnIndex(header, ['ps_lib']);
  const colRisque = findColumnIndex(header, ['risque']);
  const colRegime = findColumnIndex(header, ['nom_regime']);
  const colSiLevel = findColumnIndex(header, ['si_niveau']);
  const colSiCode = findColumnIndex(header, ['si_code']);
  const colSiNom = findColumnIndex(header, ['si_nom']);
  const colVal = findColumnIndex(header, ['val']);

  if (colYear < 0 || colPsLevel < 0 || colPsCode < 0 || colSiLevel < 0 || colSiCode < 0 || colVal < 0) {
    return csvFailure('protection_sociale', [
      'Colonnes manquantes pour le CSV Protection Sociale. Attendu : annee,ps_niveau,ps_code,ps_lib,risque,nom_regime,si_niveau,si_code,si_nom,val'
    ]);
  }

  const items: SocialProtectionRow[] = [];
  const warnings: string[] = [];
  const yearsSet = new Set<number>();

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (r.length < 7 || r.every((cell) => cell.trim() === '')) continue;

    const year = Math.round(parseCsvNumeric(r[colYear]));
    if (!isValidCsvYear(year)) {
      warnings.push(`Ligne ${i + 1} ignorée : année invalide.`);
      continue;
    }

    const psLevel = Math.round(parseCsvNumeric(r[colPsLevel]));
    const siLevel = Math.round(parseCsvNumeric(r[colSiLevel]));
    const valMillions = parseCsvNumeric(r[colVal]);
    const amount = valMillions * 1_000_000;

    yearsSet.add(year);
    items.push({
      year,
      psLevel,
      psCode: (r[colPsCode] ?? '').trim(),
      psLabel: colPsLib >= 0 ? (r[colPsLib] ?? '').trim() : '',
      risque: colRisque >= 0 ? (r[colRisque] ?? '').trim() : '',
      nomRegime: colRegime >= 0 ? (r[colRegime] ?? '').trim() : '',
      siLevel,
      siCode: (r[colSiCode] ?? '').trim(),
      siLabel: colSiNom >= 0 ? (r[colSiNom] ?? '').trim() : '',
      amount
    });
  }

  if (items.length === 0) {
    return csvFailure(
      'protection_sociale',
      ['Aucune ligne de protection sociale valide n’a pu être extraite du fichier.'],
      warnings
    );
  }

  // Compute exact consolidated total (root level psLevel=0 & siLevel=0 per year)
  const detectedYears = sortedDetectedYears(yearsSet);
  let totalAmount = 0;
  for (const yr of detectedYears) {
    const yrRows = items.filter((it) => it.year === yr);
    const root = yrRows.find((it) => it.psLevel === 0 && it.siLevel === 0);
    if (root) {
      totalAmount += root.amount;
    } else {
      totalAmount += yrRows
        .filter((it) => it.psLevel === 1 && it.siLevel === 0)
        .reduce((acc, it) => acc + it.amount, 0);
    }
  }

  return {
    kind: 'protection_sociale',
    detectedYears,
    rowCount: items.length,
    totalAmount,
    protectionSociale: items,
    errors: [],
    warnings
  };
}

export const protectionSocialeParser: CsvFileParser = {
  kind: 'protection_sociale',
  matches: isProtectionSocialeHeader,
  parse: parseProtectionSocialeCsv
};
