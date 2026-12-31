"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";

export default function MioResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const client = getSupabaseBrowserClient();
    if (!client) { setError("La connexion Supabase n'est pas configurée."); return; }
    void (async () => {
      const { data, error: sessionError } = await client.auth.getSession();
      if (sessionError) setError(sessionError.message);
      else if (data.session) setReady(true);
      else setError("Le lien est invalide ou a expiré. Demande un nouveau lien de réinitialisation.");
    })();
    const {data: listener} = client.auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
      if ((event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") && session) {
        setReady(true);
        setError("");
      }
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setMessage("");
    if (password.length < 8) { setError("Le mot de passe doit contenir au moins 8 caractères."); return; }
    if (password !== confirmation) { setError("Les deux mots de passe ne correspondent pas."); return; }
    const client = getSupabaseBrowserClient();
    if (!client) { setError("La connexion Supabase n'est pas configurée."); return; }
    setBusy(true);
    const {error: updateError} = await client.auth.updateUser({password});
    if (updateError) setError(updateError.message);
    else {
      setMessage("Ton mot de passe a été modifié. Tu peux maintenant te connecter à Mio.");
      setPassword(""); setConfirmation("");
      await client.auth.signOut();
    }
    setBusy(false);
  }

  return <main style={{minHeight:"100vh",display:"grid",placeItems:"center",padding:24,background:"#f5f7fb",fontFamily:"Inter,system-ui,sans-serif",color:"#172033"}}>
    <section style={{width:"100%",maxWidth:480,background:"#fff",border:"1px solid #e5eaf2",borderRadius:18,padding:28,boxShadow:"0 12px 36px rgba(20,35,60,.07)"}}>
      <div style={{fontSize:12,fontWeight:800,letterSpacing:".12em",color:"#687895"}}>GENESIS CORE · MIO</div>
      <h1 style={{fontSize:28,margin:"12px 0 8px"}}>Choisir un nouveau mot de passe</h1>
      <p style={{color:"#687895",lineHeight:1.6}}>Utilise le lien reçu par e-mail pour définir un nouveau mot de passe sécurisé.</p>
      {ready && !message && <form onSubmit={updatePassword} style={{display:"grid",gap:12}}>
        <label htmlFor="new-password">Nouveau mot de passe</label>
        <input id="new-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} style={{padding:13,border:"1px solid #cfd7e4",borderRadius:10,fontSize:16}}/>
        <label htmlFor="confirm-password">Confirmer le mot de passe</label>
        <input id="confirm-password" type="password" autoComplete="new-password" minLength={8} required value={confirmation} onChange={e=>setConfirmation(e.target.value)} style={{padding:13,border:"1px solid #cfd7e4",borderRadius:10,fontSize:16}}/>
        <button disabled={busy} style={{padding:13,border:0,borderRadius:10,background:"#172b4d",color:"#fff",fontWeight:700,fontSize:15}}>{busy?"Enregistrement…":"Enregistrer le nouveau mot de passe"}</button>
      </form>}
      {error && <p role="alert" style={{color:"#b42318",marginTop:14,lineHeight:1.6}}>{error}</p>}
      {message && <p role="status" style={{color:"#176b45",marginTop:14,lineHeight:1.6}}>{message}</p>}
      <p style={{marginTop:20,fontSize:14}}><Link href="/mio" style={{color:"#2457a7",fontWeight:700}}>Retour à Mio</Link></p>
    </section>
  </main>;
}
