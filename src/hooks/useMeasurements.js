import { useEffect, useState } from "react";

let request = null;

/** measurements.json, loaded once per visit: undefined while loading, null when it cannot be read. */
export default function useMeasurements() {
  const [data, setData] = useState(undefined);
  useEffect(() => {
    let active = true;
    request ||= fetch(`${process.env.PUBLIC_URL}/measurements.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .catch((err) => {
        console.error("measurements.json could not be read", err);
        request = null;
        return null;
      });
    request.then((value) => { if (active) setData(value); });
    return () => { active = false; };
  }, []);
  return data;
}
