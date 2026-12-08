/**
 * treatmentRules.ts — 治療可否の「業務ルール」を集約するモジュール。
 *
 * 日付の純粋計算（曜日・営業日・入退院日など）は utils/dateHelpers.ts に残し、
 * ここには「いつ・どの薬剤を・どのサイクルで治療できるか」という業務ルールだけを
 * 置く。これによりルール変更（薬剤追加・施行日変更など）をこの1ファイルで安全に
 * 行えるようにする。
 *
 * ── 祝日週ルールの見直し（プルヴィクト火曜オープン化）────────────────────────
 * 背景：2027年1月より、プルヴィクト製剤は月曜日が祝日でも火曜日の納入が可能。
 * 確定ルール（プルヴィクト／2027年1月1日以降）：
 *   1. 治療日(火)または退院日(水)が祝日 → クローズ（退院日＝退出基準測定不可のため）。
 *   2. 月曜だけが祝日 → 第2サイクル以降はオープン（月曜入院・火曜治療・水曜退院）／
 *      初回（第1サイクル）はクローズ（特別措置病室の看護師が手薄になるため）。
 *   3. 入院日：オープン時は月曜（祝日）に入院（2日入院を維持）。
 *   4. ルタテラ（常時）・プルヴィクト2026年12月以前：現行のまま（月曜祝日もクローズ）。
 *   5. 既存の登録済みサイクル・data.db は変更しない
 *      （新ルールは新規登録・カレンダー表示・手動編集の検証から適用）。
 * 適用範囲：今回開けるのは「月曜が祝日」のときの火曜のみ。火曜や水曜が祝日の週は
 * 従来どおりクローズ（週除外ルールは残し、月曜祝日の例外だけ外す）。
 */

import { isHoliday as checkIsHoliday } from './holidays';
import {
  isBusinessDay,
  isWeekend,
  isInNonDeliveryPeriod,
  isWeekExcludedByHoliday,
  getMondayOfWeek,
  canDeliverTreatment,
  areAllDatesBusinessDays,
  getLutetiumAdmissionDate,
  getLuPsmaAdmissionDate,
} from './dateHelpers';

export type TreatmentDrug = 'lu-psma' | 'lutetium';

/**
 * 祝日週ルール見直しの施行日。
 * この日（2027年1月1日）以降の治療日について、プルヴィクトの火曜日ルールを緩和する。
 * それより前の治療日は従来ルールのまま。
 */
export const POLICY_START = new Date(2027, 0, 1);

/** treatmentDate が施行日（2027-01-01）以降かどうか（時刻は無視して日付で比較）。 */
export const isOnOrAfterPolicyStart = (date: Date): boolean => {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return d.getTime() >= POLICY_START.getTime();
};

const addDays = (date: Date, days: number): Date => {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
};

/** 第1サイクル（初回）かどうか。cycleNumber 未指定時は「初回ではない」として扱う。 */
const isFirstCycle = (cycleNumber?: number): boolean =>
  cycleNumber !== undefined && cycleNumber <= 1;

/**
 * プルヴィクトの「月曜祝日→火曜オープン化」の例外に該当するか。
 * 以下をすべて満たすときだけ true（＝従来クローズだった火曜を開ける条件）。
 *   - 施行日（2027-01-01）以降
 *   - 治療日が火曜日
 *   - 治療日（火）自体が営業日（祝日でない）
 *   - 非入荷期間（お盆・年末年始）でない
 *   - 前日（月）が祝日である（これが従来クローズの原因だった）
 *   - 翌日＝退院日（水）が祝日・土日でない（退出基準測定ができるため）
 *   - 初回（第1サイクル）ではない（看護体制のため初回はクローズのまま）
 */
export const isPluvictoHolidayMondayOpen = (
  treatmentDate: Date,
  cycleNumber?: number,
): boolean => {
  if (!isOnOrAfterPolicyStart(treatmentDate)) return false;
  if (treatmentDate.getDay() !== 2) return false; // 火曜日のみ
  if (!isBusinessDay(treatmentDate)) return false; // 火曜が祝日ならクローズ
  if (isInNonDeliveryPeriod(treatmentDate)) return false; // お盆・年末年始

  const monday = addDays(treatmentDate, -1); // 前日（月）
  if (!checkIsHoliday(monday)) return false; // 月曜が祝日の場合だけが対象

  const wednesday = addDays(treatmentDate, 1); // 翌日＝退院日（水）
  if (checkIsHoliday(wednesday) || isWeekend(wednesday)) return false; // 水曜祝日→クローズ

  if (isFirstCycle(cycleNumber)) return false; // 初回はクローズのまま

  return true;
};

/**
 * 統合判定：指定日に、指定薬剤・指定サイクルで治療できるか。
 * 既存の canDeliverTreatment（従来ルール）に加え、プルヴィクトの月曜祝日例外だけを
 * 追加で開ける（従来オープンだった日を閉じることはない）。
 */
export const canTreat = (
  date: Date,
  drug: TreatmentDrug,
  cycleNumber?: number,
): boolean => {
  if (drug === 'lu-psma' && isPluvictoHolidayMondayOpen(date, cycleNumber)) {
    return true;
  }
  return canDeliverTreatment(date, drug);
};

/**
 * 入院日の算出。通常は従来どおり（治療日の1営業日前）。
 * ただしプルヴィクトの月曜祝日オープン時は、月曜（祝日）に入院する（2日入院を維持）。
 */
export const admissionDateFor = (
  treatmentDate: Date,
  drug: TreatmentDrug,
  cycleNumber?: number,
): Date => {
  if (drug === 'lu-psma' && isPluvictoHolidayMondayOpen(treatmentDate, cycleNumber)) {
    return addDays(treatmentDate, -1); // 月曜（祝日）入院
  }
  return drug === 'lutetium'
    ? getLutetiumAdmissionDate(treatmentDate)
    : getLuPsmaAdmissionDate(treatmentDate);
};

/**
 * 入院・治療・退院の日程が運用上成立するか。
 * 通常は「全日が営業日」を要求（areAllDatesBusinessDays）。
 * ただしプルヴィクトの月曜祝日オープン時のみ、入院日（月＝祝日）は祝日でも可とし、
 * 治療日（火）と退院日（水）が営業日であることを要求する。
 */
export const areStayDatesValid = (
  admit: Date,
  treat: Date,
  discharge: Date,
  drug: TreatmentDrug,
  cycleNumber?: number,
): boolean => {
  if (drug === 'lu-psma' && isPluvictoHolidayMondayOpen(treat, cycleNumber)) {
    return isBusinessDay(treat) && isBusinessDay(discharge);
  }
  return areAllDatesBusinessDays(admit, treat, discharge);
};

/**
 * カレンダーの「対象外週」表示用の判定（患者・サイクルに依らない一般表示）。
 * 施行日（2027-01-01）以降は、月曜だけが祝日の週はプルヴィクトが火曜オープン
 * （第2サイクル以降）となるため「対象外」とは表示しない（初回不可は凡例で注記）。
 * 火曜または水曜が祝日の週は従来どおり対象外。
 * 施行日より前は従来ルール（月・火・水いずれかが祝日なら対象外）。
 */
export const isWeekExcludedForDisplay = (date: Date): boolean => {
  if (!isOnOrAfterPolicyStart(date)) {
    return isWeekExcludedByHoliday(date);
  }
  const monday = getMondayOfWeek(date);
  const tuesday = addDays(monday, 1);
  const wednesday = addDays(monday, 2);
  // 月曜のみ祝日 → 対象外にしない（火曜オープン）。火 or 水が祝日 → 対象外。
  return checkIsHoliday(tuesday) || checkIsHoliday(wednesday);
};
