#!/usr/bin/env python3
"""Construit le site (dossier docs/) à partir de l'artefact Claude (source/artefact.html).

Pour reprendre une nouvelle version de l'artefact : remplacer source/artefact.html, puis lancer
    python3 tools/build.py
Chaque modification ci-dessous doit trouver son texte exactement une fois ; sinon la construction
s'arrête et dit laquelle ne s'applique plus (il faut alors l'adapter à la nouvelle version)."""
import pathlib, shutil, sys, hashlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC, WEB, OUT = ROOT / 'source' / 'artefact.html', ROOT / 'web', ROOT / 'docs'
VENDOR = ROOT / 'tools' / 'node' / 'node_modules' / 'firebase'

HEAD = '''<link rel="manifest" href="manifest.webmanifest">
<meta name="theme-color" content="#004a99">
<link rel="icon" type="image/png" href="icons/icon-192.png">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Dépôt">
<script src="vendor/firebase-app-compat.js"></script>
<script src="vendor/firebase-auth-compat.js"></script>
<script src="vendor/firebase-firestore-compat.js"></script>
<script src="firebase-config.js?v={V}"></script>
<script src="app-shell.js?v={V}"></script>
</head>'''

PATCHES = [
    # boutons propres à Claude (participants, commentaires, partage)
    ('<claude-people></claude-people><claude-comment></claude-comment><claude-share></claude-share>', ''),
    # chargement de Firebase et du raccordement, avant le code de l'application
    ('</head>', HEAD),
    # se déconnecter ferme vraiment la session Firebase (le mode essai garde son fonctionnement)
    ("logout:()=>{umc();pil=[];bkU();out=true;",
     "logout:()=>{umc();if(!SIM&&window.depotAuth)return window.depotAuth.signOut();pil=[];bkU();out=true;"),
    # un nouveau compte arrive directement sur sa fiche à compléter
    ("V.innerHTML=S.reg==='dup'&&k==='out'?vGate('dup'):S.reg&&['out','new','wait'].includes(k)?vRegi():vGate(k)",
     "V.innerHTML=S.reg==='dup'&&k==='out'?vGate('dup'):(S.reg||k==='new'&&!SIM)&&['out','new','wait'].includes(k)?vRegi():vGate(k)"),
    # « Retour » depuis la fiche d'inscription : on se déconnecte
    ("regx:()=>{S.reg=S.reg==='prev'?'dup':false;if(st()==='new'){",
     "regx:()=>{S.reg=S.reg==='prev'?'dup':false;if(st()==='new'&&!SIM&&window.depotAuth)return window.depotAuth.signOut();if(st()==='new'){"),
    # e-mail du compte proposé dans la fiche
    ('<input id="g_mail" type="email" maxlength="90" autocomplete="email" value="${esc(m.mail)}"',
     '<input id="g_mail" type="email" maxlength="90" autocomplete="email" value="${esc(m.mail||!pv&&PF[me]?.mail||\'\')}"'),
    # le nom et l'e-mail du compte sont connus avant d'afficher la fiche d'inscription
    ("boot=true;watch();if(me)user.profiles([me]).then(x=>Object.assign(PF,x)).catch(()=>{});",
     "if(me)await user.profiles([me]).then(x=>Object.assign(PF,x)).catch(()=>{});boot=true;watch();"),
    # tant que sa fiche n'est pas enregistrée, chacun est invité à donner son nom (prérempli)
    ("k=ro?'ro':ready&&me&&!nom0()?'nom'", "k=ro?'ro':ready&&me&&!MB.get(me)?.nom?'nom'"),
    ('<input id="nom0" required maxlength="60"', '<input id="nom0" required maxlength="60" value="\'+esc(nom0())+\'"'),
    # textes qui parlaient du compte Claude
    ("return f('<h1>Connecte-toi pour ouvrir le dépôt</h1><p>L’application te reconnaît grâce à ton compte Claude. Connecte-toi à Claude, puis recharge cette page. Le responsable du dépôt doit aussi t’avoir invité.</p>');",
     "return f('<h1>Connecte-toi pour ouvrir le dépôt</h1><p>Recharge la page pour afficher l’écran de connexion.</p>');"),
    ('<p>Ton compte Claude est déjà lié au compte <b>',
     '<p>Ton adresse e-mail est déjà liée au compte <b>'),
    ('<p class="m">Un collègue crée le sien depuis son propre compte Claude, une fois invité.</p>',
     '<p class="m">Un collègue crée le sien depuis son propre téléphone ou ordinateur.</p>'),
    ("'Le compte est lié à ton compte Claude, donc sans mot de passe à retenir. L’administrateur le valide avant le premier accès.'",
     "'Complète ta fiche pour que les collègues sachent qui tu es. L’administrateur valide ton compte avant le premier accès.'"),
    # la base se met à jour toute seule (Firestore) : pas besoin de tout relire à chaque retour sur la page
    ("document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-rfA>5000)refresh()});", ''),
]


def main():
    html = SRC.read_text(encoding='utf-8')
    ver = hashlib.sha256((html + repr(PATCHES) + ''.join(p.read_text() for p in sorted(WEB.glob('*.js')))).encode()).hexdigest()[:10]
    bad = []
    for i, (old, new) in enumerate(PATCHES, 1):
        n = html.count(old)
        if n != 1:
            bad.append(f'  modification {i} : texte trouvé {n} fois au lieu d’une\n    « {old[:110]} »')
            continue
        html = html.replace(old, new.replace('{V}', ver))
    if bad:
        sys.exit('La construction s’arrête, ces modifications ne s’appliquent plus :\n' + '\n'.join(bad))

    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir()
    (OUT / 'index.html').write_text(html, encoding='utf-8')
    for f in WEB.iterdir():
        if f.is_dir():
            shutil.copytree(f, OUT / f.name)
        else:
            shutil.copy(f, OUT / f.name)
    (OUT / 'vendor').mkdir()
    for n in ('firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-firestore-compat.js'):
        shutil.copy(VENDOR / n, OUT / 'vendor' / n)
    sw = OUT / 'sw.js'
    sw.write_text(sw.read_text().replace('{V}', ver))
    (OUT / '.nojekyll').write_text('')
    print(f'Site construit dans docs/ (version {ver}).')


if __name__ == '__main__':
    main()
