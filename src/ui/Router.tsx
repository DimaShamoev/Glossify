import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from 'react';
import { INITIAL_STACK, stackReducer, type Route } from '../lib/router/stack';
import { Button } from './components';

interface Navigation {
  readonly push: (route: Route) => void;
  readonly pop: () => void;
}

const NavigationContext = createContext<Navigation>({
  push: () => undefined,
  pop: () => undefined,
});

export const useNavigation = (): Navigation => useContext(NavigationContext);

/**
 * Stack navigation. Screens below the top stay mounted, which keeps their
 * scroll position and state for the way back.
 */
export function Router({ render }: { readonly render: (route: Route) => ReactNode }) {
  const [state, dispatch] = useReducer(stackReducer, INITIAL_STACK);
  const screens = useRef(new Map<number, HTMLElement>());
  /** What had focus when each screen was opened. */
  const openers = useRef(new Map<number, Element>());
  const { stack, leaving, nextId } = state;
  const top = stack.at(-1)?.id ?? 0;

  const push = useCallback(
    (route: Route) => {
      if (document.activeElement) openers.current.set(nextId, document.activeElement);
      dispatch({ type: 'push', route });
    },
    [nextId],
  );
  const pop = useCallback(() => {
    dispatch({ type: 'pop' });
  }, []);

  useEffect(() => {
    if (stack.length === 1) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      // Without this, Chrome closes the whole popup.
      event.preventDefault();
      pop();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [stack.length, pop]);

  useLayoutEffect(() => {
    if (leaving) {
      const opener = openers.current.get(leaving.id);
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    } else if (top !== 0) {
      screens.current.get(top)?.querySelector<HTMLElement>('[data-back]')?.focus({
        preventScroll: true,
      });
    }
  }, [top, leaving]);

  const navigation = useMemo(() => ({ push, pop }), [push, pop]);
  const entries = leaving ? [...stack, leaving] : stack;

  return (
    <NavigationContext value={navigation}>
      {entries.map((entry, depth) => {
        const position = entry === leaving ? 'leaving' : entry.id === top ? 'top' : 'under';
        return (
          <div
            key={entry.id}
            className="screen"
            data-route={entry.route.name}
            data-position={position}
            data-depth={depth}
            inert={position !== 'top'}
            ref={(element) => {
              if (element) screens.current.set(entry.id, element);
              return () => {
                screens.current.delete(entry.id);
              };
            }}
            onAnimationEnd={(event) => {
              if (position === 'leaving' && event.target === event.currentTarget) {
                dispatch({ type: 'left' });
              }
            }}
          >
            {render(entry.route)}
          </div>
        );
      })}
    </NavigationContext>
  );
}

/** Header plus scrolling body; every screen is one of these. */
export function Screen(props: {
  readonly title: string;
  readonly icon?: string;
  readonly children: ReactNode;
}) {
  const { pop } = useNavigation();
  return (
    <>
      <header className="header">
        {props.icon ? (
          <img src={props.icon} alt="" />
        ) : (
          <Button variant="quiet" aria-label="Back" data-back onClick={pop}>
            ←
          </Button>
        )}
        <h1>{props.title}</h1>
      </header>
      <main className="screen-body">{props.children}</main>
    </>
  );
}
