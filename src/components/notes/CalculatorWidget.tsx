import { useState } from 'react';
import { Calculator, ChevronDown, Delete, X } from 'lucide-react';

type Operator = '+' | '-' | '×' | '÷' | null;

export function CalculatorWidget() {
  const [open, setOpen] = useState(false);
  const [display, setDisplay] = useState('0');
  const [accumulator, setAccumulator] = useState<number | null>(null);
  const [pendingOp, setPendingOp] = useState<Operator>(null);
  const [resetNext, setResetNext] = useState(false);

  const compute = (a: number, b: number, op: Operator): number => {
    switch (op) {
      case '+':
        return a + b;
      case '-':
        return a - b;
      case '×':
        return a * b;
      case '÷':
        return b === 0 ? NaN : a / b;
      default:
        return b;
    }
  };

  const formatNum = (val: number): string => {
    if (Number.isNaN(val) || !Number.isFinite(val)) return 'Error';
    return String(Number(val.toPrecision(10)));
  };

  const inputDigit = (digit: string) => {
    if (display === 'Error') {
      setDisplay(digit);
      setResetNext(false);
      return;
    }
    if (resetNext) {
      setDisplay(digit);
      setResetNext(false);
      return;
    }
    setDisplay((prev) => (prev === '0' ? digit : prev + digit));
  };

  const inputDecimal = () => {
    if (resetNext || display === 'Error') {
      setDisplay('0.');
      setResetNext(false);
      return;
    }
    if (!display.includes('.')) {
      setDisplay((prev) => `${prev}.`);
    }
  };

  const handleOperator = (op: Exclude<Operator, null>) => {
    const current = Number(display);
    if (Number.isNaN(current)) return;

    if (accumulator !== null && pendingOp && !resetNext) {
      const result = compute(accumulator, current, pendingOp);
      setDisplay(formatNum(result));
      setAccumulator(Number.isNaN(result) ? null : result);
    } else {
      setAccumulator(current);
    }
    setPendingOp(op);
    setResetNext(true);
  };

  const handleEquals = () => {
    if (accumulator === null || !pendingOp) return;
    const current = Number(display);
    const result = compute(accumulator, current, pendingOp);
    setDisplay(formatNum(result));
    setAccumulator(null);
    setPendingOp(null);
    setResetNext(true);
  };

  const handleClear = () => {
    setDisplay('0');
    setAccumulator(null);
    setPendingOp(null);
    setResetNext(false);
  };

  const handleBackspace = () => {
    if (resetNext || display === 'Error') {
      setDisplay('0');
      setResetNext(false);
      return;
    }
    setDisplay((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
  };

  const handlePercent = () => {
    const val = Number(display);
    if (!Number.isNaN(val)) {
      setDisplay(formatNum(val / 100));
    }
  };

  const handleSign = () => {
    if (display === '0' || display === 'Error') return;
    setDisplay((prev) => (prev.startsWith('-') ? prev.slice(1) : `-${prev}`));
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed right-6 bottom-16 z-30 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg transition-transform hover:scale-105 hover:bg-slate-800 dark:border-slate-700"
        title="Abrir calculadora flotante"
      >
        <Calculator className="h-4 w-4 text-indigo-400" />
        Calculadora
      </button>
    );
  }

  return (
    <div className="fixed right-6 bottom-16 z-30 w-64 overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 text-white shadow-2xl dark:border-slate-700">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
          <Calculator className="h-3.5 w-3.5 text-indigo-400" />
          Calculadora
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            title="Minimizar"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            title="Cerrar"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Display */}
      <div className="bg-slate-950/70 px-4 py-3 text-right">
        <p className="h-4 truncate text-[11px] text-slate-400">
          {accumulator !== null && pendingOp ? `${accumulator} ${pendingOp}` : ''}
        </p>
        <p className="truncate font-mono text-2xl font-semibold tracking-tight text-white">
          {display}
        </p>
      </div>

      {/* Keypad */}
      <div className="grid grid-cols-4 gap-1.5 p-3">
        <button
          type="button"
          onClick={handleClear}
          className="rounded-lg bg-slate-800 py-2 text-xs font-semibold text-rose-300 hover:bg-slate-700"
        >
          C
        </button>
        <button
          type="button"
          onClick={handleBackspace}
          className="flex items-center justify-center rounded-lg bg-slate-800 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
          title="Borrar dígito"
        >
          <Delete className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={handlePercent}
          className="rounded-lg bg-slate-800 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
        >
          %
        </button>
        <button
          type="button"
          onClick={() => handleOperator('÷')}
          className="rounded-lg bg-indigo-600 py-2 text-sm font-semibold hover:bg-indigo-500"
        >
          ÷
        </button>

        {['7', '8', '9'].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => inputDigit(d)}
            className="rounded-lg bg-slate-800/70 py-2 text-sm font-medium hover:bg-slate-700"
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          onClick={() => handleOperator('×')}
          className="rounded-lg bg-indigo-600 py-2 text-sm font-semibold hover:bg-indigo-500"
        >
          ×
        </button>

        {['4', '5', '6'].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => inputDigit(d)}
            className="rounded-lg bg-slate-800/70 py-2 text-sm font-medium hover:bg-slate-700"
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          onClick={() => handleOperator('-')}
          className="rounded-lg bg-indigo-600 py-2 text-sm font-semibold hover:bg-indigo-500"
        >
          −
        </button>

        {['1', '2', '3'].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => inputDigit(d)}
            className="rounded-lg bg-slate-800/70 py-2 text-sm font-medium hover:bg-slate-700"
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          onClick={() => handleOperator('+')}
          className="rounded-lg bg-indigo-600 py-2 text-sm font-semibold hover:bg-indigo-500"
        >
          +
        </button>

        <button
          type="button"
          onClick={handleSign}
          className="rounded-lg bg-slate-800/70 py-2 text-xs font-medium hover:bg-slate-700"
        >
          ±
        </button>
        <button
          type="button"
          onClick={() => inputDigit('0')}
          className="rounded-lg bg-slate-800/70 py-2 text-sm font-medium hover:bg-slate-700"
        >
          0
        </button>
        <button
          type="button"
          onClick={inputDecimal}
          className="rounded-lg bg-slate-800/70 py-2 text-sm font-medium hover:bg-slate-700"
        >
          .
        </button>
        <button
          type="button"
          onClick={handleEquals}
          className="rounded-lg bg-emerald-600 py-2 text-sm font-semibold hover:bg-emerald-500"
        >
          =
        </button>
      </div>
    </div>
  );
}