import { useSearchParams } from "react-router-dom";

/** Page inputs kept in the URL query, so a result can be shared. Default values stay out of the URL. */
export function useQueryState(defaults) {
  const [params, setParams] = useSearchParams();
  const value = Object.fromEntries(Object.keys(defaults).map((key) => [key, params.get(key) ?? defaults[key]]));
  const update = (changes) =>
    setParams(
      (prev) => {
        const query = new URLSearchParams(prev);
        for (const [key, next] of Object.entries(changes)) {
          if (next === defaults[key]) query.delete(key);
          else query.set(key, next);
        }
        return query;
      },
      { replace: true, preventScrollReset: true }
    );
  return [value, update];
}
