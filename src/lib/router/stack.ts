import type { LanguageCode } from '../languages';

export type Route =
  | { readonly name: 'home' }
  | { readonly name: 'languages'; readonly from?: LanguageCode }
  | { readonly name: 'shortcuts' }
  | { readonly name: 'highlight' };

export interface Entry {
  readonly id: number;
  readonly route: Route;
}

export interface StackState {
  readonly stack: readonly Entry[];
  /** The screen just popped, kept while it slides out. */
  readonly leaving: Entry | null;
  readonly nextId: number;
}

export type StackAction =
  { readonly type: 'push'; readonly route: Route } | { readonly type: 'pop' | 'left' };

export const INITIAL_STACK: StackState = {
  stack: [{ id: 0, route: { name: 'home' } }],
  leaving: null,
  nextId: 1,
};

export function stackReducer(state: StackState, action: StackAction): StackState {
  switch (action.type) {
    case 'push':
      // Ignore a double activation of the same row.
      if (state.stack.at(-1)?.route.name === action.route.name) return state;
      return {
        stack: [...state.stack, { id: state.nextId, route: action.route }],
        leaving: null,
        nextId: state.nextId + 1,
      };
    case 'pop': {
      const top = state.stack.at(-1);
      if (!top || state.stack.length === 1) return state;
      return { ...state, stack: state.stack.slice(0, -1), leaving: top };
    }
    case 'left':
      return { ...state, leaving: null };
  }
}
