import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { CaretDownIcon } from './Icons';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

interface SelectProps<T extends string> {
  value: T;
  options: ReadonlyArray<SelectOption<T>>;
  onChange(value: T): void;
  'aria-label': string;
  /** Shown when the value matches no option. */
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

let openCount = 0;

/** True while any dropdown list is open. Lets a dialog ignore the click that only closes a list. */
export function isSelectOpen(): boolean {
  return openCount > 0;
}

const GAP = 6;
const EDGE = 8;

/**
 * A dropdown drawn by the app, so its list matches the rest of the UI on every platform.
 * The list is portalled to the body, so dialogs that scroll or clip never cut it off.
 * Keyboard: arrows move, Home/End jump, Enter or Space choose, Escape or Tab close.
 */
export function Select<T extends string>({ value, options, onChange, 'aria-label': label, placeholder, disabled, className }: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(() => Math.max(0, options.findIndex((option) => option.value === value)));
  const [position, setPosition] = useState<{ top: number; left: number; width: number; above: boolean } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const listId = useId();
  const selected = options.find((option) => option.value === value);

  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) trigger.current?.focus();
  };

  const openList = () => {
    if (disabled) return;
    setActive(Math.max(0, options.findIndex((option) => option.value === value)));
    setOpen(true);
  };

  const choose = (option: SelectOption<T>) => {
    onChange(option.value);
    close(true);
  };

  // Place the list under the trigger, or above it when there is no room below.
  useLayoutEffect(() => {
    if (!open || !trigger.current) return;
    const rect = trigger.current.getBoundingClientRect();
    const height = list.current?.offsetHeight ?? 0;
    const above = rect.bottom + GAP + height > window.innerHeight - EDGE && rect.top - GAP - height > EDGE;
    setPosition({
      top: above ? rect.top - GAP - height : rect.bottom + GAP,
      left: Math.min(rect.left, window.innerWidth - rect.width - EDGE),
      width: rect.width,
      above,
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!trigger.current?.contains(target) && !list.current?.contains(target)) close(false);
    };
    const onScroll = () => close(false);
    document.addEventListener('mousedown', onPointer);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      window.removeEventListener('resize', onScroll);
    };
  }, [open]);

  // Keyboard focus moves into the list when it opens, so arrow keys and Escape reach it.
  useEffect(() => {
    if (!open) return;
    openCount += 1;
    return () => {
      openCount -= 1;
    };
  }, [open]);

  // The list is hidden until it is positioned, and hidden elements can't take focus, so wait for the position.
  useEffect(() => {
    if (open && position) list.current?.focus({ preventScroll: true });
  }, [open, position]);

  useEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const onTriggerKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
      event.preventDefault();
      if (!open) openList();
    }
  };

  const onListKey = (event: KeyboardEvent<HTMLUListElement>) => {
    const last = options.length - 1;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        setActive((index) => Math.min(last, index + 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        setActive((index) => Math.max(0, index - 1));
        break;
      case 'Home':
        event.preventDefault();
        setActive(0);
        break;
      case 'End':
        event.preventDefault();
        setActive(last);
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (options[active]) choose(options[active]);
        break;
      case 'Escape':
        // Closes only the list, not the dialog that contains it.
        event.preventDefault();
        event.stopPropagation();
        close(true);
        break;
      case 'Tab':
        close(false);
        break;
    }
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={`select-trigger ${open ? 'open' : ''} ${className ?? ''}`}
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-haspopup="listbox"
        disabled={disabled}
        onClick={() => (open ? close(false) : openList())}
        onKeyDown={onTriggerKey}
      >
        <span className={`select-value ${selected ? '' : 'placeholder'}`}>{selected?.label ?? placeholder ?? ''}</span>
        <CaretDownIcon size={14} />
      </button>

      {open &&
        createPortal(
          <ul
            ref={list}
            id={listId}
            role="listbox"
            aria-label={label}
            tabIndex={-1}
            className={`select-list ${position?.above ? 'above' : ''}`}
            style={{
              top: position?.top ?? -9999,
              left: position?.left ?? 0,
              width: position?.width ?? 160,
              visibility: position ? 'visible' : 'hidden',
            }}
            onKeyDown={onListKey}
          >
            {options.map((option, index) => {
              const isSelected = option.value === value;
              return (
                <li
                  key={option.value}
                  role="option"
                  aria-selected={isSelected}
                  className={`select-option ${index === active ? 'active' : ''} ${isSelected ? 'selected' : ''}`}
                  onMouseEnter={() => setActive(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(option)}
                >
                  <span className="select-check" aria-hidden>
                    {isSelected ? '✓' : ''}
                  </span>
                  {option.label}
                </li>
              );
            })}
          </ul>,
          document.body,
        )}
    </>
  );
}
