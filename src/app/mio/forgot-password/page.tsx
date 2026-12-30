"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export default function MioForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function sendReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const client = getSupabaseBrowserClient();
      if (!client) {
        throw new Error("La connexion Supabase n'est pas configurée pour cet environnement.");
      }

      const { error: resetError } = await client.auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
        { redirectTo: `${window.location.origin}/auth/callback?next=%2Fmio%2Freset-password` }
      );

      if (resetError) throw resetError;

      setMessage(
        "La demande a été transmise. Si cette adresse correspond à un compte, un e-mail de réinitialisation sera envoyé. Vérifie aussi les courriers indésirables."
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de transmettre la demande. Réessaie dans quelques instants."
      );
    } finally {
      setBusy(false);
    }
  }

  return <main style={{minHeight:"100vh",display:"grid",placeItems:"center",padding:24,background:"#f5f7fb",fontFamily:"Inter,system-ui,sans-serif",color:"#172033"}}>
    <section style={{width:"100%",maxWidth:480,background:"#fff",border:"1px solid #e5eaf2",borderRadius:18,padding:28,boxShadow:"0 12px 36px rgba(20,35,60,.07)"}}>
      <div style={{fontSize:12,fontWeight:800,letterSpacing:".12em",color:"#687895"}}>GENESIS CORE · MIO</div>
      <h1 style={{fontSize:28,margin:"12px 0 8px"}}>Réinitialiser le mot de passe</h1>
      <p style={{color:"#687895",lineHeight:1.6}}>Indique l'adresse e-mail de ton compte Mio. Nous t'enverrons un lien sécurisé pour choisir un nouveau mot de passe.</p>
      <form onSubmit={sendReset} style={{display:"grid",gap:12}}>
        <label htmlFor="reset-email">Adresse e-mail</label>
        <input id="reset-email" type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="Ton adresse e-mail" style={{padding:13,border:"1px solid #cfd7e4",borderRadius:10,fontSize:16}}/>
        <button disabled={busy} style={{padding:13,border:0,borderRadius:10,background:"#172b4d",color:"#fff",fontWeight:700,fontSize:15,opacity:busy?.65:1}}>{busy?"Envoi…":"Envoyer le lien de réinitialisation"}</button>
      </form>
      {error && <p role="alert" style={{color:"#b42318",marginTop:14,lineHeight:1.6}}>{error}</p>}
      {message && <p role="status" style={{color:"#176b45",marginTop:14,lineHeight:1.6}}>{message}</p>}
      <p style={{marginTop:20,fontSize:14}}><Link href="/mio" style={{color:"#2457a7",fontWeight:700}}>Retour à la connexion Mio</Link></p>
    </section>
  </main>;
}
