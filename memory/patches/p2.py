p="components/reels/ContinueWatchingRow.jsx"; s=open(p).read()
s=s.replace('const Thumb = ({ item, onOpen, onRemove, dark }) => (\n  <div className="relative shrink-0 w-24" data-testid={`cw-item-${item.id}`}>\n    <button type="button" onClick={onOpen} className="block w-24 aspect-[9/14]',
 '// compact (perfil): 72 px de ancho = −25 % respecto a los 96 px de Reels, misma proporción 9:14\nconst Thumb = ({ item, onOpen, onRemove, dark, compact }) => (\n  <div className={`relative shrink-0 ${compact ? "w-[72px]" : "w-24"}`} data-testid={`cw-item-${item.id}`}>\n    <button type="button" onClick={onOpen} className={`block ${compact ? "w-[72px]" : "w-24"} aspect-[9/14]')
s=s.replace('<span className="w-8 h-8 rounded-full bg-white/85 grid place-items-center"><Play className="w-4 h-4','<span className={`${compact ? "w-7 h-7" : "w-8 h-8"} rounded-full bg-white/85 grid place-items-center`}><Play className="w-4 h-4')
s=s.replace('<div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1">{items.map((it) => <Thumb key={it.id} item={it} dark={dark} onOpen={() => open(it)} onRemove={() => remove(it.id)} />)}</div>',
 '<div className="flex gap-2.5 overflow-x-auto pb-2 -mx-1 px-1 scrollbar-none" style={{ WebkitOverflowScrolling: "touch" }}>{items.map((it) => <Thumb key={it.id} item={it} dark={dark} compact onOpen={() => open(it)} onRemove={() => remove(it.id)} />)}</div>')
open(p,"w").write(s)

p="pages/UserProfilePage.jsx"; s=open(p).read()
s=s.replace('<div className="flex justify-between items-end -mt-14 mb-4">','<div className="flex flex-wrap justify-between items-end gap-y-3 -mt-14 mb-4" data-testid="profile-head-row">')
s=s.replace('''            {!isOwnProfile && token && (
              <div className="flex gap-2">
                <Button variant="ghost" size="icon" onClick={handleStartChat}''','''            {!isOwnProfile && token && (
              <div className="flex items-center gap-1.5 sm:gap-2 ml-auto max-w-full flex-wrap justify-end" data-testid="profile-actions">
                <Button variant="ghost" size="icon" onClick={handleStartChat}''')
s=s.replace('<Calendar className="w-3.5 h-3.5" />Se unio en {formatDate(profile.created_at)}','<Calendar className="w-3.5 h-3.5" />{__t("Se unió en")} {formatDate(profile.created_at)}')
s=s.replace('<p className="text-[11px] text-muted-foreground">{posts.length} publicaciones</p>','<p className="text-[11px] text-muted-foreground">{posts.length} {__t("publicaciones")}</p>')
s=s.replace('className="w-24 h-24 rounded-full border-4 border-background object-cover"','className="w-24 h-24 rounded-full border-4 border-background object-cover shrink-0 bg-muted"')
open(p,"w").write(s)
print("ok")
