import React, { useEffect, useState } from "react";
import { supabase } from "./lib/supabaseClient";
 // ✅ using your existing client

export default function TestSupabase() {
  const [status, setStatus] = useState("Checking connection...");

  useEffect(() => {
    async function checkConnection() {
      const { data, error } = await supabase.from("users").select("*").limit(1);
      if (error) {
        setStatus("❌ Connection failed: " + error.message);
      } else {
        setStatus("✅ Connected successfully to Supabase!");
      }
    }
    checkConnection();
  }, []);

  return (
    <div style={{ padding: 20, fontSize: 18 }}>
      <h2>{status}</h2>
    </div>
  );
}
