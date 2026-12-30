'use client';
import { persianDigits } from '@/lib/api';

import {
  forwardRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
} from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import styles from './otp-input.module.scss';

export type OtpMode = 'numeric' | 'alphanumeric';
export type OtpStatus = 'idle' | 'error' | 'success';
export type OtpInputHandle = { clear: () => void; focus: () => void };
export type OtpInputProps = {
  length?: number;
  mode?: OtpMode;
  defaultValue?: string;
  onChange?: (value: string) => void;
  onComplete?: (value: string) => void;
  status?: OtpStatus;
  errorMessage?: ReactNode;
  successMessage?: ReactNode;
  hint?: ReactNode;
  label?: string;
  groupEvery?: number;
  digitLocale?: 'fa' | 'en';
  disabled?: boolean;
  autoFocus?: boolean;
  focusOnError?: boolean;
  className?: string;
  ref?: Ref<OtpInputHandle>;
};

function cellCount(length: number) {
  return Number.isFinite(length) ? Math.max(1, Math.floor(length)) : 6;
}
function sanitize(value: string, mode: OtpMode) {
  const normalized =
    mode === 'numeric'
      ? value.replace(/[۰-۹٠-٩]/g, (digit) =>
          String(digit.charCodeAt(0) - (digit >= '۰' ? 0x06f0 : 0x0660)),
        )
      : value;
  return normalized.replace(mode === 'numeric' ? /[^0-9]/g : /[^a-zA-Z0-9]/g, '');
}
function resize(cells: string[], length: number, mode: OtpMode) {
  return Array.from({ length }, (_, index) => sanitize(cells[index] || '', mode).slice(0, 1));
}

export function useOtpInput({
  length = 6,
  mode = 'numeric',
  defaultValue = '',
  onChange,
  onComplete,
  disabled = false,
  autoFocus = false,
  status = 'idle',
  focusOnError = true,
}: OtpInputProps = {}) {
  const count = cellCount(length);
  const [storedCells, setCells] = useState(() =>
    resize(sanitize(defaultValue, mode).split(''), count, mode),
  );
  const cells = resize(storedCells, count, mode);
  const current = useRef(cells);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const internalFocus = useRef(false);
  const callbacks = useRef({ onChange, onComplete });
  useLayoutEffect(() => {
    current.current = cells;
    callbacks.current = { onChange, onComplete };
  });
  const commit = useCallback((next: string[]) => {
    if (next.length === current.current.length && next.every((c, i) => c === current.current[i]))
      return;
    current.current = next;
    setCells(next);
    const value = next.join('');
    callbacks.current.onChange?.(value);
    if (next.every(Boolean)) callbacks.current.onComplete?.(value);
  }, []);
  const moveFocus = useCallback(
    (index: number) => {
      if (disabled) return;
      const target = Math.max(0, Math.min(count - 1, index));
      internalFocus.current = true;
      inputs.current[target]?.focus();
      inputs.current[target]?.select();
      internalFocus.current = false;
    },
    [count, disabled],
  );
  const focus = useCallback(() => {
    const empty = current.current.findIndex((c) => !c);
    moveFocus(empty < 0 ? 0 : empty);
  }, [moveFocus]);
  const clear = useCallback(() => {
    commit(Array(count).fill(''));
    moveFocus(0);
  }, [commit, count, moveFocus]);

  useEffect(() => {
    const next = resize(storedCells, count, mode);
    if (storedCells.length !== next.length || storedCells.some((c, i) => c !== next[i])) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Reconcile dynamic length/mode with committed inputs, focus and parent callbacks.
      setCells(next);
      callbacks.current.onChange?.(next.join(''));
      if (next.every(Boolean)) callbacks.current.onComplete?.(next.join(''));
      if (activeIndex !== null && activeIndex >= count) moveFocus(count - 1);
    }
  }, [count, mode, storedCells, activeIndex, moveFocus]);
  const autoFocused = useRef(false);
  useEffect(() => {
    if (!autoFocus || disabled || autoFocused.current) return;
    const frame = requestAnimationFrame(() => {
      autoFocused.current = true;
      focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [autoFocus, disabled, focus]);
  const previousStatus = useRef<OtpStatus>('idle');
  useEffect(() => {
    if (status === 'error' && previousStatus.current !== 'error' && focusOnError) {
      if (disabled) return;
      moveFocus(0);
    }
    previousStatus.current = status;
  }, [status, disabled, focusOnError, moveFocus]);

  const distribute = (text: string, index: number) => {
    const valid = sanitize(text, mode);
    if (!valid || disabled) return;
    const start = valid.length >= count ? 0 : index;
    const next = [...current.current];
    const chars = valid.slice(0, count - start).split('');
    chars.forEach((char, offset) => {
      next[start + offset] = char;
    });
    commit(next);
    moveFocus(Math.min(start + chars.length, count - 1));
  };
  const getInputProps = (
    index: number,
  ): InputHTMLAttributes<HTMLInputElement> & {
    ref: (element: HTMLInputElement | null) => void;
  } => ({
    ref: (element) => {
      inputs.current[index] = element;
    },
    value: cells[index],
    disabled,
    type: 'text',
    dir: 'ltr',
    inputMode: mode === 'numeric' ? 'numeric' : 'text',
    autoComplete: index === 0 ? 'one-time-code' : 'off',
    autoCapitalize: 'none',
    autoCorrect: 'off',
    spellCheck: false,
    onChange: (event) => {
      if (disabled) return;
      if (!event.target.value) {
        const next = [...current.current];
        next[index] = '';
        commit(next);
      } else {
        const native = event.nativeEvent as InputEvent;
        // Mobile keyboards may append to the last filled cell instead of replacing its selection.
        const text =
          native.inputType === 'insertText' && native.data?.length === 1
            ? native.data
            : event.target.value;
        distribute(text, index);
      }
    },
    onPaste: (event) => {
      event.preventDefault();
      distribute(event.clipboardData.getData('text'), index);
    },
    onFocus: (event) => {
      const empty = current.current.findIndex((c) => !c);
      if (!internalFocus.current && empty >= 0 && empty < index) {
        moveFocus(empty);
        return;
      }
      setActiveIndex(index);
      event.target.select();
    },
    onBlur: () => setActiveIndex(null),
    onClick: (event) => event.currentTarget.select(),
    onKeyDown: (event) => {
      if (disabled || event.nativeEvent.isComposing) return;
      const next = [...current.current];
      switch (event.key) {
        case 'Backspace': {
          event.preventDefault();
          const target = next[index] ? index : Math.max(0, index - 1);
          next[target] = '';
          commit(next);
          moveFocus(target);
          break;
        }
        case 'Delete':
          event.preventDefault();
          next[index] = '';
          commit(next);
          break;
        case 'ArrowLeft':
          event.preventDefault();
          moveFocus(index - 1);
          break;
        case 'ArrowRight':
          event.preventDefault();
          moveFocus(index + 1);
          break;
        case 'Home':
          event.preventDefault();
          moveFocus(0);
          break;
        case 'End':
          event.preventDefault();
          moveFocus(count - 1);
          break;
        default:
          if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.length === 1) {
            event.preventDefault();
            distribute(event.key, index);
          }
      }
    },
  });
  return { cells, value: cells.join(''), activeIndex, getInputProps, clear, focus };
}

export const OtpInput = forwardRef<OtpInputHandle, OtpInputProps>(function OtpInput(
  {
    label = 'کد تأیید',
    groupEvery = 3,
    digitLocale = 'en',
    status = 'idle',
    hint,
    errorMessage,
    successMessage,
    className,
    ...options
  },
  ref,
) {
  const otp = useOtpInput({ ...options, status });
  const id = useId();
  const reduced = useReducedMotion();
  useImperativeHandle(ref, () => ({ clear: otp.clear, focus: otp.focus }), [otp.clear, otp.focus]);
  const message = status === 'error' ? errorMessage : status === 'success' ? successMessage : hint;
  return (
    <div
      className={[styles.root, className].filter(Boolean).join(' ')}
      data-status={status}
      data-disabled={options.disabled || undefined}
    >
      <label id={`${id}-label`} htmlFor={`${id}-0`} className={styles.label}>
        {label}
      </label>
      <motion.div
        role="group"
        aria-labelledby={`${id}-label`}
        aria-describedby={message ? `${id}-message` : undefined}
        className={styles.cells}
        dir="ltr"
        animate={{ x: status === 'error' && !reduced ? [0, -5, 5, -4, 4, 0] : 0 }}
        transition={{ duration: reduced ? 0 : 0.35 }}
      >
        {otp.cells.map((char, index) => (
          <span
            key={index}
            className={styles.cell}
            data-active={otp.activeIndex === index || undefined}
            data-group-start={
              (groupEvery > 0 && index > 0 && index % groupEvery === 0) || undefined
            }
          >
            <input
              {...otp.getInputProps(index)}
              id={`${id}-${index}`}
              className={styles.input}
              aria-label={`${label}، نویسهٔ ${index + 1} از ${otp.cells.length}`}
              aria-invalid={status === 'error'}
              aria-describedby={message ? `${id}-message` : undefined}
            />
            <span className={styles.character} aria-hidden="true">
              <AnimatePresence mode="popLayout" initial={false}>
                {char && (
                  <motion.span
                    key={char}
                    initial={
                      reduced ? false : { opacity: 0, y: 7, scale: 0.85, filter: 'blur(3px)' }
                    }
                    animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
                    exit={
                      reduced
                        ? { opacity: 0 }
                        : { opacity: 0, y: -6, scale: 0.9, filter: 'blur(3px)' }
                    }
                    transition={
                      reduced ? { duration: 0 } : { type: 'spring', stiffness: 450, damping: 30 }
                    }
                  >
                    {digitLocale === 'fa' ? persianDigits(char) : char}
                  </motion.span>
                )}
              </AnimatePresence>
            </span>
            {!char && otp.activeIndex === index && !options.disabled && (
              <span className={styles.caret} aria-hidden="true" />
            )}
          </span>
        ))}
      </motion.div>
      <div
        id={`${id}-message`}
        className={styles.message}
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        <AnimatePresence mode="wait" initial={false}>
          {message && (
            <motion.div
              key={status}
              initial={{ opacity: reduced ? 1 : 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduced ? 0 : 0.15 }}
            >
              {typeof message === 'string' || typeof message === 'number'
                ? persianDigits(message)
                : message}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
});
