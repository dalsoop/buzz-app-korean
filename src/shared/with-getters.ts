// Added by dalsoop for GUJO Chat; see NOTICE-KOREAN.
/** `{ ...value, ...extra }` with the getters of `value` kept, not read once:
 * a title translated in a getter then follows the app's language. */
export const withGetters = <T extends object, E extends object>(
  value: T,
  extra: E,
) =>
  Object.defineProperties(
    {},
    {
      ...Object.getOwnPropertyDescriptors(value),
      ...Object.getOwnPropertyDescriptors(extra),
    },
  ) as Omit<T, keyof E> & E;
