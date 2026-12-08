import { ChevronLeft, ChevronRight } from 'lucide-react';
import { isHoliday as checkIsHoliday } from '../../utils/holidays';
import { isWeekExcludedForDisplay } from '../../utils/treatmentRules';
import type { OccupiedSlot } from '../../shared/contracts/patient';

interface OccupancyCalendarProps {
  currentMonth: Date;
  onPreviousMonth: () => void;
  onNextMonth: () => void;
  getTreatmentsForDate: (date: Date) => OccupiedSlot[];
}

export function OccupancyCalendar({ currentMonth, onPreviousMonth, onNextMonth, getTreatmentsForDate }: OccupancyCalendarProps) {
  const getDaysInMonth = (year: number, month: number) => {
    return new Date(year, month + 1, 0).getDate();
  };

  const getFirstDayOfMonth = (year: number, month: number) => {
    return new Date(year, month, 1).getDay();
  };

  const getCalendarDays = () => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const daysInMonth = getDaysInMonth(year, month);
    const firstDay = getFirstDayOfMonth(year, month);

    const days = [];

    for (let i = 0; i < firstDay; i++) {
      days.push(null);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      days.push(new Date(year, month, day));
    }

    return days;
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6 no-print">
        <button
          onClick={onPreviousMonth}
          className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
        >
          <ChevronLeft className="w-6 h-6 text-gray-600" />
        </button>
        <h4 className="text-2xl font-bold text-gray-900">
          {currentMonth.getFullYear()}年 {currentMonth.getMonth() + 1}月
        </h4>
        <button
          onClick={onNextMonth}
          className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
        >
          <ChevronRight className="w-6 h-6 text-gray-600" />
        </button>
      </div>

      <div className="print-title">
        {currentMonth.getFullYear()}年 {currentMonth.getMonth() + 1}月 治療スケジュール
      </div>

      <div className="calendar-grid">
        <div className="calendar-header">日</div>
        <div className="calendar-header">月</div>
        <div className="calendar-header">火</div>
        <div className="calendar-header">水</div>
        <div className="calendar-header">木</div>
        <div className="calendar-header">金</div>
        <div className="calendar-header">土</div>

        {getCalendarDays().map((day, index) => {
          if (!day) {
            return <div key={`empty-${index}`} className="calendar-day empty"></div>;
          }

          const treatments = getTreatmentsForDate(day);
          const isToday = day.toDateString() === new Date().toDateString();
          const isWeekendDay = day.getDay() === 0 || day.getDay() === 6;
          const isHolidayDay = checkIsHoliday(day);
          // 治療対象外週は平日のみ視覚的に示す。2027年1月以降は「月曜のみ祝日」の週は
          // プルヴィクトが火曜オープン（初回を除く）となるため対象外表示にしない。
          const isExcludedWeekday = !isWeekendDay && !isHolidayDay && isWeekExcludedForDisplay(day);

          return (
            <div
              key={day.toISOString()}
              className={`calendar-day ${isToday ? 'today' : ''} ${isWeekendDay || isHolidayDay ? 'weekend' : ''}`}
              style={isExcludedWeekday ? {
                background: 'repeating-linear-gradient(45deg, #f9fafb, #f9fafb 6px, #f3f4f6 6px, #f3f4f6 12px)'
              } : undefined}
            >
              <div className="calendar-day-number">
                {day.getDate()}
                {isHolidayDay && <span className="holiday-badge">祝</span>}
                {isExcludedWeekday && (
                  <span
                    className="holiday-badge"
                    style={{ background: '#9ca3af' }}
                    title="月・火・水が祝日の週のため治療対象外"
                  >
                    対象外
                  </span>
                )}
              </div>
              <div className="calendar-treatments">
                {treatments.map((treatment, idx) => {
                  let dayLabel = '';
                  let className = 'treatment-item ';

                  if (treatment.treatmentType.includes('プルヴィクト')) {
                    if (treatment.isAdmission) {
                      className += 'treatment-pluvicto-admission';
                      dayLabel = '入院';
                    } else if (treatment.isDischarge) {
                      className += 'treatment-pluvicto-discharge';
                      dayLabel = '退院';
                    } else if (treatment.isTreatmentDay) {
                      className += 'treatment-pluvicto';
                      dayLabel = '治療';
                    } else {
                      className += 'treatment-pluvicto';
                    }
                  } else if (treatment.treatmentType.includes('ルタテラ')) {
                    if (treatment.isAdmission) {
                      className += 'treatment-lutetium-admission';
                      dayLabel = '入院';
                    } else if (treatment.isDischarge) {
                      className += 'treatment-lutetium-discharge';
                      dayLabel = '退院';
                    } else if (treatment.isTreatmentDay) {
                      className += 'treatment-lutetium';
                      dayLabel = '治療';
                    } else {
                      className += 'treatment-lutetium';
                    }
                  }

                  return (
                    <div key={idx} className={className}>
                      <div className="treatment-patient">{treatment.patientName}</div>
                      <div className="treatment-type">
                        {treatment.treatmentType}
                        {dayLabel && <span className="ml-1 font-bold">({dayLabel})</span>}
                      </div>
                      <div className="treatment-cycle">第{treatment.cycleNumber}回</div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-6 p-4 bg-gray-50 rounded-lg">
        <div className="space-y-3">
          <div className="font-semibold text-gray-700">プルヴィクト（Lu-PSMA-617）</div>
          <div className="flex flex-wrap gap-4 text-sm ml-4">
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded bg-blue-500"></div>
              <span>治療日</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded bg-pink-500"></div>
              <span>入院日</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded bg-purple-500"></div>
              <span>退院日</span>
            </div>
          </div>

          <div className="font-semibold text-gray-700 mt-4">ルタテラ</div>
          <div className="flex flex-wrap gap-4 text-sm ml-4">
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded bg-green-500"></div>
              <span>治療日</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded bg-amber-500"></div>
              <span>入院日</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded bg-indigo-500"></div>
              <span>退院日</span>
            </div>
          </div>

          <div className="font-semibold text-gray-700 mt-4">その他</div>
          <div className="flex flex-wrap gap-4 text-sm ml-4">
            <div className="flex items-center gap-2">
              <div
                className="w-4 h-4 rounded border border-gray-300"
                style={{ background: 'repeating-linear-gradient(45deg, #f9fafb, #f9fafb 3px, #f3f4f6 3px, #f3f4f6 6px)' }}
              ></div>
              <span>治療対象外週（火または水が祝日。2026年12月以前は月・火・水いずれか）</span>
            </div>
          </div>
          <div className="text-xs text-gray-500 ml-4 mt-2 leading-relaxed">
            ※2027年1月以降、月曜のみが祝日の週は、プルヴィクトの火曜治療が可能です
            （月曜入院・火曜治療・水曜退院）。ただし<strong>初回（第1サイクル）は不可</strong>です。
          </div>
        </div>
      </div>
    </div>
  );
}
