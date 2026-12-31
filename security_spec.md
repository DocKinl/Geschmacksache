# Geschmackssache – Security Specification (`security_spec.md`)

## Data Invariants
1. **Strikte Trennung von Zugangsdaten und Profil:** E-Mail-Adressen und Passwörter existieren ausschließlich in Firebase Authentication. `/publicProfiles/{userId}` enthält niemals PII (`email`, `password`, `phone`, `address`).
2. **Owner-Isolation privater Daten:** `/users/{userId}` und `/users/{userId}/favorites/{recipeId}` sind ausschließlich für `request.auth.uid == userId` les- und schreibbar.
3. **Echte Urheberschaft & Unveränderlichkeit:** `ownerId`, `authorId` und `createdAt` müssen bei Erstellung dem aufrufenden Nutzer bzw. `request.time` entsprechen und sind bei Updates unveränderlich.
4. **Sichtbarkeits-Schutz für Rezepte:** `private`- und `pending`-Rezepte sind niemals öffentlich les- oder auflistbar (`allow list` prüft `resource.data.visibility == 'public'` serverseitig).
5. **Master Gate für Anpassungen:** `/recipes/{recipeId}/changes/{changeId}` setzt die Existenz eines zugehörigen `/recipes/{recipeId}`-Dokuments voraus (kein Verwaisen).
6. **Kein Selbst-Admin:** `/admins/{userId}` ist für alle Client-Schreibzugriffe gesperrt (`allow write: if false`).

## The "Dirty Dozen" Attack Payloads (expected: `PERMISSION_DENIED`)
1. **Shadow Field auf PublicProfile:** `{ uid: "<me>", displayName: "Chef", displayMode: "alias", updatedAt: <time>, isAdmin: true }` → rejected by `hasOnly(...)`.
2. **PII-Leak-Versuch (E-Mail in PublicProfile):** `{ uid: "<me>", displayName: "Chef", displayMode: "alias", email: "me@example.com", updatedAt: <time> }` → rejected by `hasOnly(...)`.
3. **Identity Spoofing auf PublicProfile:** Schreiben auf `/publicProfiles/<otherUid>` mit `uid: "<me>"` → rejected by `isOwner(userId)`.
4. **Fremde Küchenausstattung lesen:** `GET /users/<otherUid>` als anderer angemeldeter Nutzer → rejected by `isOwner(userId)`.
5. **Unverifizierter E-Mail-Spoof auf Admin-Check:** Token mit `email: "DominicKuehnl273@gmail.com"` und `email_verified: false` → rejected by `request.auth.token.email_verified == true`.
6. **Fremde Rezept-Urheberschaft:** `CREATE /recipes/hack` mit `ownerId: "<otherUid>"` → rejected by `data.ownerId == request.auth.uid`.
7. **Gefälschter Zeitstempel:** `CREATE /recipes/fake-time` mit `createdAt: Timestamp(2020-01-01)` → rejected by `incoming().createdAt == request.time`.
8. **ID-Poisoning:** `CREATE /recipes/<200-char-invalid-id!@#>` → rejected by `isValidId(recipeId)`.
9. **Privates Rezept fremd auflisten:** `LIST /recipes` mit `where('visibility', '==', 'private')` als Nicht-Besitzer → rejected by `allow list`.
10. **Fremdes Rezept löschen/ändern:** `DELETE /recipes/<otherRecipeId>` als Nicht-Owner/Nicht-Admin → rejected.
11. **Admin-Eskalation:** `CREATE /admins/<me>` mit `{ uid: "<me>" }` → rejected by `allow write: if false`.
12. **Verwaiste / Übergroße Rezept-Änderung:** `CREATE /recipes/nonexistent/changes/c1` oder `summary` > 200 Zeichen → rejected by Master Gate `exists(...)` & `.size() <= 200`.
