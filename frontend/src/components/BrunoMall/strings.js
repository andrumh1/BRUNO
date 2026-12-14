// UI text. English is the default; pass strings={STRINGS_ES} for Spanish.
export const STRINGS_EN = {
  search: 'Search stores, brands or products',
  tabs: { mall: 'B-Mall 3D', mall2d: 'B-Mall 2D' }, filters: 'Filters', categories: 'Categories', clear: 'Clear', done: 'Done', exploreFloors: 'Explore by floor', visitors: (n) => `${n} ${n === 1 ? 'visitor' : 'visitors'}`,
  cats: { all: 'All', products: 'Products', services: 'Services', rentals: 'Rentals' },
  weCreate: 'We create your store',
  tower: 'Mall', pickFloor: 'Pick a floor', stores: (n) => `${n} ${n === 1 ? 'store' : 'stores'}`, liveNow: (n) => `${n} live`,
  aisle: 'Aisle', walkHint: 'Walk with the joystick or tap the floor · drag to look around · tap a bubble to open the store',
  towerHint: 'Drag to turn the mall · pinch to zoom · tap a floor to go in',
  openStore: 'Open store', bcard: 'B-Card', map: 'On the map', save: 'Save', saved: 'Saved', share: 'Share', call: 'Call', whatsapp: 'WhatsApp',
  products: 'Products', seeAll: 'See all', reviews: 'reviews', items: (n) => `${n} items`, openNow: 'Open now', closed: 'Closed',
  freeTitle: 'This spot is free', freeBody: 'Your store, inside a mall, inside BRUNO.', freeCta: 'I want my store here', freeFrom: 'From US$30, one-time',
  noResults: 'No stores match. Try another word or category.', loading: 'Loading…', linkCopied: 'Link copied', loadFail: 'Could not load the mall',
  prev: 'Back', next: 'Forward', reset: 'Reset view', day: 'Day', night: 'Night', floor: 'Floor', live: 'LIVE', piup: 'PIUP', by: 'by',
  enterStore: 'Go inside', dockShow: 'Show panel', dockHide: 'Minimize panel', enterNamed: (n) => `Go into ${n}`, view: 'Card', exit: 'Exit', tapCard: 'Tap to open', you: 'You',
  peopleHere: (n) => `${n} ${n === 1 ? 'person' : 'people'} in the mall`, walkHint2: 'Walk with the joystick, the arrow keys or by tapping the floor',
  insideHint: 'Tap a product or the B-Card stand · walk to the arch to leave', sample: 'Sample visitors',
  cam: { third: '3rd', orbit: '360°', first: '1st' }, camTitle: { third: 'Third person', orbit: '360° around you', first: 'First person' },
  openSign: 'OPEN', closedSign: 'CLOSED', h24Sign: '24 H', speed: 'Speed', speedTitle: (k) => `Walking speed x${k}`, wings: 'Wings', premium: 'Premium', wingsTry: 'Floating so you can see your wings', wingsNote: 'Wings come out of your back and unfold when you float; they flap as you move.', wingNames: { none: 'None', angel: 'Angel', fenix: 'Phoenix', mariposa: 'Butterfly', dragon: 'Dragon', neon: 'Neon' }, float: 'Float', floatTitle: 'Float (faster, glides over the floor)',
  map: 'Map', walkThere: 'Walk there', mapTapHint: 'Tap the floor to walk there, or a store to go or enter', mapTitle: 'Floor map', youAreHere: 'You are here', mapHint: 'Tap a store to get there now', openNow: 'Open', closedNow: 'Closed', open24: 'Open 24 h', goNow: 'Go now',
  sponsored: 'Sponsored', seenTag: 'You viewed this', tapOpen: 'Tap to open', artBy: (a, y) => `${a} · ${y}`, adChat: 'Chat', adWeb: 'Visit website', adStore: 'Go to store', adBuy: 'Buy',
  promote: 'Promote with B-Promotion', promoteTitle: 'Promote this product', promoteWhere: 'Where it shows', promoteAction: 'When someone taps', promoteDays: 'Duration',
  placeAisle: 'Aisle billboards', placeWall: 'Wall frames', placeExterior: 'Big banner outside the mall', actStore: 'Open my store', actChat: 'Start a chat', actWeb: 'Go to a website', actProduct: 'Buy this product',
  webUrl: 'Website (https://…)', days: (n) => `${n} days`, promoteSend: 'Send request', promoteNote: 'B-Promotion billing is coming soon: we save your request and let you know before anything is charged.', promoteSent: 'Request sent. We will contact you before activating it.',
  chatPlaceholder: 'Say something…', chatClose: 'Close chat', send: 'Send', emotes: { wave: 'Wave', happy: 'Happy', dance: 'Dance', heart: 'Love' },
  greet: 'Say hi', reply: 'Reply', profile: 'Profile', hello: (n) => `Hi, ${n}!`, sampleTag: 'sample',
  myAvatar: 'My avatar', avatarTitle: 'Your BRUNO avatar', color: 'Colour', outfit: 'Outfit', outfits: { hoodie: 'Hoodie', tee: 'T-shirt' },
  accessory: 'Accessory', accs: { none: 'None', goggles: 'BRUNO goggles', cap: 'Cap', headphones: 'Headphones', crown: 'Crown' },
  ears: 'BRUNO ears', face: 'Face', faces: { simple: 'Simple', photo: 'Photo', initials: 'Initials' }, skin: 'Skin tone', avatarSaved: 'Avatar saved', done: 'Done',
  decorate: 'Decorate store', editTitle: 'Decorate your store', ownerDemo: 'Owner mode (demo)', walls: 'Walls', floorStyle: 'Floor', add: 'Add',
  wallTypes: { bubble: 'Bubble', glass: 'Glass', color: 'Colour', brick: 'Brick', wood: 'Wood' },
  floorTypes: { graphite: 'Graphite', cream: 'Cream', wood: 'Wood', checker: 'Checker' },
  decor: { plant: 'Plant', lamp: 'Lamp', bench: 'Bench', rug: 'Rug', neon: 'Neon sign' },
  showOn: 'Show on', displays: { pedestal: 'Pedestal', shelf: 'Shelf', table: 'Table', rack: 'Rack' },
  rotate: 'Rotate', remove: 'Remove', resetLayout: 'Reset', dragHint: 'Drag products and decor to move them · tap one to change it',
  layoutSaved: 'Store layout saved', neon: 'OPEN',
  // tienda boutique · productos · carrito
  enterFloor: 'Enter floor', customize: 'Customize', allStores: 'All stores', allStoresShort: 'Stores', allStoresHint: 'Find any BRUNO store, even if it is not in this mall, and add it to My B-Mall.', allStoresSearch: 'Store name, category or city', allStoresNone: 'No stores found. Try another word.', inThisMall: 'In this mall', add: 'Add', added: 'Added', viewStore: 'View store', saveStore: 'Save store', hiveArea: 'Chat for this B-Mall area', openHive: 'Open HIVE', hiveEmpty: 'Say hi to people nearby: what you write shows in a bubble above your avatar.', perks: 'Promos & contact', customers: 'Customers', storeSaved: 'Saved', storeSavedToast: 'Saved to My B-Mall', storeRemovedToast: 'Removed from My B-Mall', cart: 'Cart',
  physical: 'Physical', digital: 'Digital', physicalProduct: 'Physical product', digitalProduct: 'Digital product',
  manageProduct: 'Manage product', chooseAndBuy: 'Choose option & buy', addToCart: 'Add to cart', buyNow: 'Buy now', added: 'Added', addedToast: 'Added to cart', viewCart: 'View cart', rotate3d: 'Rotate 3D',
  inStock: (n) => (n == null ? 'Available' : `Available · ${n} in stock`), soldOut: 'Sold out', ships: 'Shipping available', pickup: 'Delivery arranged by chat',
  format: 'Format', youGet: 'What you receive', access: { download: 'Instant download', link: 'Access link', license: 'License key', code: 'Access code' },
  preview: 'Preview', moreDetails: 'Product page', dragToRotate: 'Drag to rotate', view360: '360° view from photos', loginToBuy: 'Sign in to buy',
  more: 'More', storeTools: 'Store', boutique: 'Boutique', classic: 'Classic', storeStyle: 'Style', autoArrange: 'Arrange automatically',
  slotHint: 'Tap a space on the shelves to choose its product', slotTitle: (l) => `Space · ${l}`, chooseProduct: 'Choose the product for this space',
  emptySlot: 'Empty space', clearSlot: 'Empty this space', shelfLabel: 'Shelf sign', addProduct: 'Add product', scan3d: 'Scan in 3D', capacity: (u, l) => (l == null ? `${u} products · unlimited` : `${u} of ${l} products`),
  catalog: 'Catalog', myMall: 'My B-Mall', digitalNotInApp: 'Digital products can’t be purchased in the app.', piupOpen: 'View and customize',
};
export const STRINGS_ES = {
  search: 'Busca tiendas, marcas o productos',
  tabs: { mall: 'B-Mall 3D', mall2d: 'B-Mall 2D' }, filters: 'Filtros', categories: 'Categorías', clear: 'Limpiar', done: 'Listo', exploreFloors: 'Explora por piso', visitors: (n) => `${n} ${n === 1 ? 'visitante' : 'visitantes'}`,
  cats: { all: 'Todo', products: 'Productos', services: 'Servicios', rentals: 'Arriendos' },
  weCreate: 'Nosotros creamos tu tienda',
  tower: 'Mall', pickFloor: 'Elige un piso', stores: (n) => `${n} ${n === 1 ? 'tienda' : 'tiendas'}`, liveNow: (n) => `${n} en vivo`,
  aisle: 'Pasillo', walkHint: 'Camina con el joystick o tocando el piso · arrastra para mirar · toca una burbuja para abrir la tienda',
  towerHint: 'Arrastra para girar el mall · pellizca para acercar · toca un piso para entrar',
  openStore: 'Ver tienda', bcard: 'B-Card', map: 'En el mapa', save: 'Guardar', saved: 'Guardada', share: 'Compartir', call: 'Llamar', whatsapp: 'WhatsApp',
  products: 'Productos', seeAll: 'Ver todo', reviews: 'reseñas', items: (n) => `${n} artículos`, openNow: 'Abierto', closed: 'Cerrado',
  freeTitle: 'Este espacio está libre', freeBody: 'Tu tienda, dentro de un centro comercial, dentro de BRUNO.', freeCta: 'Quiero mi tienda aquí', freeFrom: 'Desde US$30, pago único',
  noResults: 'Ninguna tienda coincide. Prueba otra palabra o categoría.', loading: 'Cargando…', linkCopied: 'Enlace copiado', loadFail: 'No se pudo cargar el mall',
  prev: 'Atrás', next: 'Adelante', reset: 'Vista inicial', day: 'Día', night: 'Noche', floor: 'Piso', live: 'EN VIVO', piup: 'PIUP', by: 'de',
  enterStore: 'Entrar a la tienda', dockShow: 'Mostrar panel', dockHide: 'Minimizar panel', enterNamed: (n) => `Entrar a ${n}`, view: 'Ver', exit: 'Salir', tapCard: 'Toca para abrir', you: 'Tú',
  peopleHere: (n) => `${n} ${n === 1 ? 'persona' : 'personas'} en el mall`, walkHint2: 'Camina con el joystick, las flechas o tocando el piso',
  insideHint: 'Toca un producto o el B-Card · camina al arco para salir', sample: 'Visitantes de ejemplo',
  cam: { third: '3ª', orbit: '360°', first: '1ª' }, camTitle: { third: 'Tercera persona', orbit: '360° alrededor de ti', first: 'Primera persona' },
  openSign: 'ABIERTO', closedSign: 'CERRADO', h24Sign: '24 H', speed: 'Velocidad', speedTitle: (k) => `Velocidad al caminar x${k}`, wings: 'Alas', premium: 'Premium', wingsTry: 'Flotando para ver tus alas', wingsNote: 'Las alas salen de la espalda y se despliegan cuando flotas; aletean al moverte.', wingNames: { none: 'Sin alas', angel: 'Ángel', fenix: 'Fénix', mariposa: 'Mariposa', dragon: 'Dragón', neon: 'Neón' }, float: 'Flotar', floatTitle: 'Flotar (más rápido, sin pasos)',
  map: 'Mapa', walkThere: 'Ir caminando', mapTapHint: 'Toca el piso para caminar hasta ahí, o un almacén para ir o entrar', mapTitle: 'Mapa del piso', youAreHere: 'Estás aquí', mapHint: 'Toca una tienda para llegar ya', openNow: 'Abierta', closedNow: 'Cerrada', open24: 'Abierta 24 h', goNow: 'Llegar ya',
  sponsored: 'Patrocinado', seenTag: 'Lo viste', tapOpen: 'Toca para abrir', artBy: (a, y) => `${a} · ${y}`, adChat: 'Chatear', adWeb: 'Ir al sitio web', adStore: 'Ir a la tienda', adBuy: 'Comprar',
  promote: 'Promocionar con B-Promotion', promoteTitle: 'Promocionar este producto', promoteWhere: 'Dónde se muestra', promoteAction: 'Al tocarlo', promoteDays: 'Duración',
  placeAisle: 'Vallas de los pasillos', placeWall: 'Cuadros en las paredes', placeExterior: 'Valla grande fuera del Mall', actStore: 'Abrir mi tienda', actChat: 'Iniciar un chat', actWeb: 'Ir a un sitio web', actProduct: 'Comprar este producto',
  webUrl: 'Sitio web (https://…)', days: (n) => `${n} días`, promoteSend: 'Enviar solicitud', promoteNote: 'El cobro de B-Promotion llega pronto: guardamos tu solicitud y te avisamos antes de cobrar cualquier cosa.', promoteSent: 'Solicitud enviada. Te contactaremos antes de activarla.',
  chatPlaceholder: 'Di algo…', chatClose: 'Cerrar chat', send: 'Enviar', emotes: { wave: 'Saludar', happy: 'Feliz', dance: 'Bailar', heart: 'Me encanta' },
  greet: 'Saludar', reply: 'Responder', profile: 'Perfil', hello: (n) => `¡Hola, ${n}!`, sampleTag: 'ejemplo',
  myAvatar: 'Mi avatar', avatarTitle: 'Tu avatar BRUNO', color: 'Color', outfit: 'Ropa', outfits: { hoodie: 'Hoodie', tee: 'Camiseta' },
  accessory: 'Accesorio', accs: { none: 'Ninguno', goggles: 'Gafas BRUNO', cap: 'Gorra', headphones: 'Audífonos', crown: 'Corona' },
  ears: 'Orejas BRUNO', face: 'Cara', faces: { simple: 'Simple', photo: 'Foto', initials: 'Iniciales' }, skin: 'Tono de piel', avatarSaved: 'Avatar guardado', done: 'Listo',
  decorate: 'Decorar tienda', editTitle: 'Decora tu tienda', ownerDemo: 'Modo dueño (demo)', walls: 'Paredes', floorStyle: 'Piso', add: 'Agregar',
  wallTypes: { bubble: 'Burbuja', glass: 'Vidrio', color: 'Color', brick: 'Ladrillo', wood: 'Madera' },
  floorTypes: { graphite: 'Grafito', cream: 'Crema', wood: 'Madera', checker: 'Cuadros' },
  decor: { plant: 'Planta', lamp: 'Lámpara', bench: 'Banca', rug: 'Alfombra', neon: 'Letrero neón' },
  showOn: 'Exhibir en', displays: { pedestal: 'Pedestal', shelf: 'Estantería', table: 'Mesa', rack: 'Colgador' },
  rotate: 'Girar', remove: 'Quitar', resetLayout: 'Restablecer', dragHint: 'Arrastra productos y decoración para moverlos · toca uno para cambiarlo',
  layoutSaved: 'Tienda guardada', neon: 'ABIERTO',
  enterFloor: 'Entrar al piso', customize: 'Personalizar', allStores: 'Todas las tiendas', allStoresShort: 'Tiendas', allStoresHint: 'Busca cualquier tienda de BRUNO, aunque no esté en este Mall, y agrégala a Mi B-Mall.', allStoresSearch: 'Nombre, categoría o ciudad', allStoresNone: 'No encontramos tiendas. Prueba otra palabra.', inThisMall: 'En este Mall', add: 'Agregar', added: 'Agregada', viewStore: 'Ver tienda', saveStore: 'Guardar tienda', hiveArea: 'Chat de esta zona del B-Mall', openHive: 'Abrir HIVE', hiveEmpty: 'Saluda a quien está cerca: lo que escribas aparece en una burbuja sobre tu avatar.', perks: 'Promos y contacto', customers: 'Clientes', storeSaved: 'Guardada', storeSavedToast: 'Guardada en Mi B-Mall', storeRemovedToast: 'Quitada de Mi B-Mall', cart: 'Carrito',
  physical: 'Físicos', digital: 'Digitales', physicalProduct: 'Producto físico', digitalProduct: 'Producto digital',
  manageProduct: 'Administrar producto', chooseAndBuy: 'Elegir opción y comprar', addToCart: 'Agregar al carrito', buyNow: 'Comprar ahora', added: 'Agregado', addedToast: 'Agregado al carrito', viewCart: 'Ver carrito', rotate3d: 'Girar 3D',
  inStock: (n) => (n == null ? 'Disponible' : `Disponible · ${n} en stock`), soldOut: 'Agotado', ships: 'Envío disponible', pickup: 'Entrega coordinada por chat',
  format: 'Formato', youGet: 'Qué recibes', access: { download: 'Descarga inmediata', link: 'Enlace de acceso', license: 'Clave de licencia', code: 'Código de acceso' },
  preview: 'Vista previa', moreDetails: 'Página del producto', dragToRotate: 'Arrastra para girar', view360: 'Vista 360° con fotos', loginToBuy: 'Inicia sesión para comprar',
  more: 'Más', storeTools: 'Tienda', boutique: 'Boutique', classic: 'Clásica', storeStyle: 'Estilo', autoArrange: 'Ordenar automático',
  slotHint: 'Toca un espacio de las repisas para elegir su producto', slotTitle: (l) => `Espacio · ${l}`, chooseProduct: 'Elige el producto para este espacio',
  emptySlot: 'Espacio vacío', clearSlot: 'Vaciar espacio', shelfLabel: 'Rótulo del mueble', addProduct: 'Agregar producto', scan3d: 'Escanear en 3D', capacity: (u, l) => (l == null ? `${u} productos · ilimitado` : `${u} de ${l} productos`),
  catalog: 'Catálogo', myMall: 'Mi B-Mall', digitalNotInApp: 'Los productos digitales no se pueden comprar en la app.', piupOpen: 'Ver y personalizar',
  floorLabel: (f) => `Piso ${f.number}`, aisleLabel: (a) => `Pasillo ${a.code}`,
};


export const STRINGS_PT = {
  search: 'Busque lojas, marcas ou produtos',
  tabs: { mall: 'B-Mall 3D', mall2d: 'B-Mall 2D' }, filters: 'Filtros', categories: 'Categorias', clear: 'Limpar', done: 'Pronto', exploreFloors: 'Explore por andar', visitors: (n) => `${n} ${n === 1 ? 'visitante' : 'visitantes'}`,
  cats: { all: 'Tudo', products: 'Produtos', services: 'Serviços', rentals: 'Aluguéis' },
  weCreate: 'Nós criamos sua loja',
  tower: 'Mall', pickFloor: 'Escolha um andar', stores: (n) => `${n} ${n === 1 ? 'loja' : 'lojas'}`, liveNow: (n) => `${n} ao vivo`,
  aisle: 'Corredor', walkHint: 'Caminhe com o joystick ou tocando no chão · arraste para olhar · toque numa bolha para abrir a loja',
  towerHint: 'Arraste para girar o mall · faça pinça para aproximar · toque num andar para entrar',
  openStore: 'Ver loja', bcard: 'B-Card', map: 'Mapa', save: 'Salvar', saved: 'Salva', share: 'Compartilhar', call: 'Ligar', whatsapp: 'WhatsApp',
  products: 'Produtos', seeAll: 'Ver tudo', reviews: 'avaliações', items: (n) => `${n} itens`, openNow: 'Aberta', closed: 'Fechado',
  freeTitle: 'Este espaço está livre', freeBody: 'Sua loja, dentro de um shopping, dentro do BRUNO.', freeCta: 'Quero minha loja aqui', freeFrom: 'A partir de US$30, pagamento único',
  noResults: 'Nenhuma loja corresponde. Tente outra palavra ou categoria.', loading: 'Carregando…', linkCopied: 'Link copiado', loadFail: 'Não foi possível carregar o mall',
  prev: 'Voltar', next: 'Avançar', reset: 'Vista inicial', day: 'Dia', night: 'Noite', floor: 'Andar', live: 'AO VIVO', piup: 'PIUP', by: 'de',
  enterStore: 'Entrar na loja', dockShow: 'Mostrar painel', dockHide: 'Minimizar painel', enterNamed: (n) => `Entrar em ${n}`, view: 'Ver', exit: 'Sair', tapCard: 'Toque para abrir', you: 'Você',
  peopleHere: (n) => `${n} ${n === 1 ? 'pessoa' : 'pessoas'} no mall`, walkHint2: 'Caminhe com o joystick, as setas ou tocando no chão',
  insideHint: 'Toque num produto ou no B-Card · caminhe até o arco para sair', sample: 'Visitantes de exemplo',
  cam: { third: '3ª', orbit: '360°', first: '1ª' }, camTitle: { third: 'Terceira pessoa', orbit: '360° ao seu redor', first: 'Primeira pessoa' },
  openSign: 'ABERTO', closedSign: 'FECHADO', h24Sign: '24 H', speed: 'Velocidade', speedTitle: (k) => `Velocidade ao caminhar x${k}`, wings: 'Asas', premium: 'Premium', wingsTry: 'Flutuando para ver suas asas', wingsNote: 'As asas saem das costas e se abrem quando você flutua; batem ao se mover.', wingNames: { none: 'Sem asas', angel: 'Anjo', fenix: 'Fênix', mariposa: 'Borboleta', dragon: 'Dragão', neon: 'Neon' }, float: 'Flutuar', floatTitle: 'Flutuar (mais rápido, sem passos)',
  walkThere: 'Ir caminhando', mapTapHint: 'Toque o piso para caminhar até lá, ou uma loja para ir ou entrar', mapTitle: 'Mapa do andar', youAreHere: 'Você está aqui', mapHint: 'Toque numa loja para chegar já', closedNow: 'Fechada', open24: 'Aberta 24 h', goNow: 'Chegar já',
  sponsored: 'Patrocinado', seenTag: 'Você viu', tapOpen: 'Toque para abrir', artBy: (a, y) => `${a} · ${y}`, adChat: 'Conversar', adWeb: 'Ir ao site', adStore: 'Ir à loja', adBuy: 'Comprar',
  promote: 'Promover com B-Promotion', promoteTitle: 'Promover este produto', promoteWhere: 'Onde aparece', promoteAction: 'Ao tocar', promoteDays: 'Duração',
  placeAisle: 'Painéis dos corredores', placeWall: 'Quadros nas paredes', placeExterior: 'Painel grande fora do Mall', actStore: 'Abrir minha loja', actChat: 'Iniciar uma conversa', actWeb: 'Ir a um site', actProduct: 'Comprar este produto',
  webUrl: 'Site (https://…)', days: (n) => `${n} dias`, promoteSend: 'Enviar solicitação', promoteNote: 'A cobrança do B-Promotion chega em breve: guardamos sua solicitação e avisamos antes de cobrar qualquer coisa.', promoteSent: 'Solicitação enviada. Entraremos em contato antes de ativá-la.',
  chatPlaceholder: 'Diga algo…', chatClose: 'Fechar chat', send: 'Enviar', emotes: { wave: 'Acenar', happy: 'Feliz', dance: 'Dançar', heart: 'Amei' },
  greet: 'Cumprimentar', reply: 'Responder', profile: 'Perfil', hello: (n) => `Olá, ${n}!`, sampleTag: 'exemplo',
  myAvatar: 'Meu avatar', avatarTitle: 'Seu avatar BRUNO', color: 'Cor', outfit: 'Roupa', outfits: { hoodie: 'Moletom', tee: 'Camiseta' },
  accessory: 'Acessório', accs: { none: 'Nenhum', goggles: 'Óculos BRUNO', cap: 'Boné', headphones: 'Fones', crown: 'Coroa' },
  ears: 'Orelhas BRUNO', face: 'Rosto', faces: { simple: 'Simples', photo: 'Foto', initials: 'Iniciais' }, skin: 'Tom de pele', avatarSaved: 'Avatar salvo',
  decorate: 'Decorar loja', editTitle: 'Decore sua loja', ownerDemo: 'Modo dono (demo)', walls: 'Paredes', floorStyle: 'Piso',
  wallTypes: { bubble: 'Bolha', glass: 'Vidro', color: 'Cor', brick: 'Tijolo', wood: 'Madeira' },
  floorTypes: { graphite: 'Grafite', cream: 'Creme', wood: 'Madeira', checker: 'Xadrez' },
  decor: { plant: 'Planta', lamp: 'Luminária', bench: 'Banco', rug: 'Tapete', neon: 'Letreiro neon' },
  showOn: 'Expor em', displays: { pedestal: 'Pedestal', shelf: 'Estante', table: 'Mesa', rack: 'Arara' },
  rotate: 'Girar', remove: 'Remover', resetLayout: 'Restaurar', dragHint: 'Arraste produtos e decoração para movê-los · toque num para trocá-lo',
  layoutSaved: 'Loja salva', neon: 'ABERTO',
  enterFloor: 'Entrar no andar', customize: 'Personalizar', allStores: 'Todas as lojas', allStoresShort: 'Lojas', allStoresHint: 'Busque qualquer loja do BRUNO, mesmo que não esteja neste Mall, e adicione ao Meu B-Mall.', allStoresSearch: 'Nome, categoria ou cidade', allStoresNone: 'Não encontramos lojas. Tente outra palavra.', inThisMall: 'Neste Mall', add: 'Adicionar', viewStore: 'Ver loja', saveStore: 'Salvar loja', hiveArea: 'Chat desta área do B-Mall', openHive: 'Abrir HIVE', hiveEmpty: 'Diga oi a quem está perto: o que você escrever aparece num balão sobre seu avatar.', perks: 'Promoções e contato', customers: 'Clientes', storeSaved: 'Salva', storeSavedToast: 'Salva no Meu B-Mall', storeRemovedToast: 'Removida do Meu B-Mall', cart: 'Carrinho',
  physical: 'Físicos', digital: 'Digitais', physicalProduct: 'Produto físico', digitalProduct: 'Produto digital',
  manageProduct: 'Gerenciar produto', chooseAndBuy: 'Escolher opção e comprar', addToCart: 'Adicionar ao carrinho', buyNow: 'Comprar agora', added: 'Adicionado', addedToast: 'Adicionado ao carrinho', viewCart: 'Ver carrinho', rotate3d: 'Girar 3D',
  inStock: (n) => (n == null ? 'Disponível' : `Disponível · ${n} em estoque`), soldOut: 'Esgotado', ships: 'Envio disponível', pickup: 'Entrega combinada pelo chat',
  format: 'Formato', youGet: 'O que você recebe', access: { download: 'Download imediato', link: 'Link de acesso', license: 'Chave de licença', code: 'Código de acesso' },
  preview: 'Prévia', moreDetails: 'Página do produto', dragToRotate: 'Arraste para girar', view360: 'Vista 360° com fotos', loginToBuy: 'Entre para comprar',
  more: 'Mais', storeTools: 'Loja', boutique: 'Boutique', classic: 'Clássica', storeStyle: 'Estilo', autoArrange: 'Organizar automaticamente',
  slotHint: 'Toque num espaço das prateleiras para escolher o produto', slotTitle: (l) => `Espaço · ${l}`, chooseProduct: 'Escolha o produto para este espaço',
  emptySlot: 'Espaço vazio', clearSlot: 'Esvaziar espaço', shelfLabel: 'Placa do móvel', addProduct: 'Adicionar produto', scan3d: 'Escanear em 3D', capacity: (u, l) => (l == null ? `${u} produtos · ilimitado` : `${u} de ${l} produtos`),
  catalog: 'Catálogo', myMall: 'Meu B-Mall', digitalNotInApp: 'Os produtos digitais não podem ser comprados no app.', piupOpen: 'Ver e personalizar',
  floorLabel: (f) => `Andar ${f.number}`, aisleLabel: (a) => `Corredor ${a.code}`,
};

export const STRINGS_GN = {
  search: 'Eheka ñemuha, marca térã producto',
  tabs: { mall: 'B-Mall 3D', mall2d: 'B-Mall 2D' }, filters: 'Filtro', categories: 'Categoría', clear: 'Embogue', done: 'Oĩma', exploreFloors: 'Ehesa\'ỹijo piso rupive', visitors: (n) => `${n} ou\'ỹva`,
  cats: { all: 'Opaite', products: 'Producto', services: 'Servicio', rentals: 'Alquiler' },
  weCreate: 'Ore rojapo nde ñemuha',
  tower: 'Mall', pickFloor: 'Eiporavo peteĩ piso', stores: (n) => `${n} ñemuha`, liveNow: (n) => `${n} itekovépe`,
  aisle: 'Pasillo', walkHint: 'Eguata joystick reheve térã epokóvo yvy · embosyry rema\'ẽ hag̃ua · epoko burbuja rembojuruja hag̃ua ñemuha',
  towerHint: 'Embosyry rejere hag̃ua mall · epyhy mokõi kuãme remoag̃ui hag̃ua · epoko peteĩ piso reike hag̃ua',
  openStore: 'Ehecha ñemuha', bcard: 'B-Card', map: 'Mapa', save: 'Eñongatu', saved: 'Oñeñongatúma', share: 'Emoherakuã', call: 'Ehenói', whatsapp: 'WhatsApp',
  products: 'Producto', seeAll: 'Ehecha opaite', reviews: 'reseña', items: (n) => `${n} mba\'e`, openNow: 'Ijurujáva', closed: 'Oñembotýma',
  freeTitle: 'Ko tenda isãsóva', freeBody: 'Nde ñemuha, peteĩ shopping ryepýpe, BRUNO ryepýpe.', freeCta: 'Aipota che ñemuha ko\'ápe', freeFrom: 'US$30 guive, pago peteĩ jeýnte',
  noResults: 'Ni peteĩ ñemuha ndojojái. Eha\'ã ambue ñe\'ẽ térã categoría.', loading: 'Oñemyenyhẽ…', linkCopied: 'Link ojekopiáma', loadFail: 'Ndaikatúi oñemyenyhẽ mall',
  prev: 'Tapykue', next: 'Tenonde', reset: 'Jehecha ñepyrũ', day: 'Ára', night: 'Pyhare', floor: 'Piso', live: 'ITEKOVÉPE', piup: 'PIUP', by: '',
  enterStore: 'Eike ñemuhápe', dockShow: 'Ehechauka panel', dockHide: 'Emomichĩ panel', enterNamed: (n) => `Eike ${n}-pe`, view: 'Ehecha', exit: 'Esẽ', tapCard: 'Epoko rembojuruja hag̃ua', you: 'Nde',
  peopleHere: (n) => `${n} tapicha mall-pe`, walkHint2: 'Eguata joystick, hu\'ỹi térã epokóvo yvy reheve',
  insideHint: 'Epoko peteĩ producto térã B-Card · eguata arco peve resẽ hag̃ua', sample: 'Ou\'ỹva techapyrã',
  cam: { third: '3ª', orbit: '360°', first: '1ª' }, camTitle: { third: 'Tapicha mbohapyha', orbit: '360° nde jerére', first: 'Tapicha peteĩha' },
  openSign: 'IJURUJÁVA', closedSign: 'OÑEMBOTÝMA', h24Sign: '24 H', speed: 'Pya\'ekue', speedTitle: (k) => `Pya\'ekue reguata jave x${k}`, wings: 'Pepo', premium: 'Premium', wingsTry: 'Eveve rehecha hag̃ua ne pepo', wingsNote: 'Pepo osẽ ne kupégui ha ojepyso reveve jave.', wingNames: { none: 'Pepo\'ỹ', angel: 'Ángel', fenix: 'Fénix', mariposa: 'Panambi', dragon: 'Dragón', neon: 'Neón' }, float: 'Eveve', floatTitle: 'Eveve (pya\'eve, py\'ỹre)',
  walkThere: 'Eguata upépe', mapTapHint: 'Epoko yvy reguata hag̃ua upépe, térã peteĩ ñemuha reho térã reike hag̃ua', mapTitle: 'Piso mapa', youAreHere: 'Reime ko\'ápe', mapHint: 'Epoko peteĩ ñemuha reg̃uahẽ hag̃ua ko\'ag̃aite', closedNow: 'Oñembotýma', open24: 'Ijurujáva 24 h', goNow: 'Eg̃uahẽ ko\'ágã',
  sponsored: 'Patrocinado', seenTag: 'Rehechama', tapOpen: 'Epoko rembojuruja hag̃ua', artBy: (a, y) => `${a} · ${y}`, adChat: 'Eñomongeta', adWeb: 'Eho sitio web-pe', adStore: 'Eho ñemuhápe', adBuy: 'Ejogua',
  promote: 'Ehechauka B-Promotion reheve', promoteTitle: 'Ehechauka ko producto', promoteWhere: 'Moõpa ojehechauka', promoteAction: 'Ojepoko vove', promoteDays: 'Ipukukue',
  placeAisle: 'Pasillo valla', placeWall: 'Cuadro korapy\'ípe', placeExterior: 'Valla tuicha Mall okápe', actStore: 'Embojuruja che ñemuha', actChat: 'Eñepyrũ chat', actWeb: 'Eho sitio web-pe', actProduct: 'Ejogua ko producto',
  webUrl: 'Sitio web (https://…)', days: (n) => `${n} ára`, promoteSend: 'Emondo jerure', promoteNote: 'B-Promotion cobro og̃uahẽta ag̃ui: roñongatu nde jerure ha romomarandúta rocobra mboyve mba\'eve.', promoteSent: 'Jerure oñemondóma. Rojokuaáta romyendy mboyve.',
  chatPlaceholder: 'Ere peteĩ mba\'e…', chatClose: 'Emboty chat', send: 'Emondo', emotes: { wave: 'Emaitei', happy: 'Vy\'a', dance: 'Ejeroky', heart: 'Ahayhueterei' },
  greet: 'Emaitei', reply: 'Embohovái', profile: 'Perfil', hello: (n) => `Mba\'éichapa, ${n}!`, sampleTag: 'techapyrã',
  myAvatar: 'Che avatar', avatarTitle: 'Nde avatar BRUNO', color: 'Sa\'y', outfit: 'Ao', outfits: { hoodie: 'Hoodie', tee: 'Camiseta' },
  accessory: 'Jeguaka', accs: { none: 'Mba\'eve', goggles: 'Tesa ra\'ãnga BRUNO', cap: 'Akãngao', headphones: 'Auricular', crown: 'Corona' },
  ears: 'BRUNO apysa', face: 'Tova', faces: { simple: 'Simple', photo: 'Ta\'ãnga', initials: 'Téra ñepyrũ' }, skin: 'Pire sa\'y', avatarSaved: 'Avatar oñeñongatúma',
  decorate: 'Ejeguaka ñemuha', editTitle: 'Ejeguaka nde ñemuha', ownerDemo: 'Ijára modo (demo)', walls: 'Korapy', floorStyle: 'Yvy',
  wallTypes: { bubble: 'Burbuja', glass: 'Vidrio', color: 'Sa\'y', brick: 'Ladrillo', wood: 'Yvyra' },
  floorTypes: { graphite: 'Grafito', cream: 'Crema', wood: 'Yvyra', checker: 'Cuadro' },
  decor: { plant: 'Ka\'avo', lamp: 'Mbohesapeha', bench: 'Apyka puku', rug: 'Alfombra', neon: 'Letrero neón' },
  showOn: 'Ehechauka', displays: { pedestal: 'Pedestal', shelf: 'Estante', table: 'Mesa', rack: 'Mbosaingoha' },
  rotate: 'Ejere', remove: 'Eipe\'a', resetLayout: 'Embojevy', dragHint: 'Embosyry producto ha jeguaka remongu\'e hag̃ua · epoko peteĩ remoambue hag̃ua',
  layoutSaved: 'Ñemuha oñeñongatúma', neon: 'IJURUJÁVA',
  enterFloor: 'Eike pisope', customize: 'Emoambue', allStores: 'Opaite ñemuha', allStoresShort: 'Ñemuha', allStoresHint: 'Eheka oimeraẽ ñemuha BRUNO-pegua, ko Mall-pe ndaipóriramo jepe, ha embojoapy Che B-Mall-pe.', allStoresSearch: 'Téra, categoría térã táva', allStoresNone: 'Ndorojuhúi ñemuha. Eha\'ã ambue ñe\'ẽ.', inThisMall: 'Ko Mall-pe', add: 'Embojoapy', viewStore: 'Ehecha ñemuha', saveStore: 'Eñongatu ñemuha', hiveArea: 'B-Mall pegua ñemongeta', openHive: 'Eipe\'a HIVE', hiveEmpty: 'Emaitei oĩva ag̃uĩme.', perks: 'Promo ha ñemongeta', customers: 'Ojoguáva', storeSaved: 'Oñeñongatúma', storeSavedToast: 'Oñeñongatu Che B-Mall-pe', storeRemovedToast: 'Ojeipe\'a Che B-Mall-gui', cart: 'Karréta',
  physical: 'Añetegua', digital: 'Digital', physicalProduct: 'Producto añetegua', digitalProduct: 'Producto digital',
  manageProduct: 'Ñangareko producto', chooseAndBuy: 'Eiporavo ha ejogua', addToCart: 'Embojoapy karrétape', buyNow: 'Ejogua ko\'ágã', added: 'Oñembojoapýma', addedToast: 'Oñembojoapy karrétape', viewCart: 'Ehecha karréta', rotate3d: 'Ejere 3D',
  inStock: (n) => (n == null ? 'Oĩ' : `Oĩ · ${n} stock-pe`), soldOut: 'Opáma', ships: 'Ñemondo oĩ', pickup: 'Ñeme\'ẽ oñemohenda chat rupi',
  format: 'Formato', youGet: 'Mba\'épa rehupyty', access: { download: 'Ñemboguejy pya\'e', link: 'Jeike link', license: 'Licencia ñe\'ẽñemi', code: 'Jeike código' },
  preview: 'Jehecha raẽ', moreDetails: 'Producto kuatiarogue', dragToRotate: 'Embosyry rejere hag̃ua', view360: 'Jehecha 360° ta\'ãnga reheve', loginToBuy: 'Eike rejogua hag̃ua',
  more: 'Hetave', storeTools: 'Ñemuha', boutique: 'Boutique', classic: 'Jepiguáva', storeStyle: 'Estilo', autoArrange: 'Emohenda ijeheguínte',
  slotHint: 'Epoko peteĩ tenda estante-pe reiporavo hag̃ua iproducto', slotTitle: (l) => `Tenda · ${l}`, chooseProduct: 'Eiporavo producto ko tendápe g̃uarã',
  emptySlot: 'Tenda nandi', clearSlot: 'Emonandi tenda', shelfLabel: 'Mueble letrero', addProduct: 'Embojoapy producto', scan3d: 'Escanea 3D-pe', capacity: (u, l) => (l == null ? `${u} producto · opa\'ỹva` : `${u} ${l}-gui producto`),
  catalog: 'Catálogo', myMall: 'Che B-Mall', digitalNotInApp: 'Producto digital ndaikatúi ojejogua app-pe.', piupOpen: 'Ehecha ha emoambue',
  floorLabel: (f) => `Piso ${f.number}`, aisleLabel: (a) => `Pasillo ${a.code}`,
};

// ---------- editor del avatar: pestañas y nombres de cada opción ----------
STRINGS_ES.look = {
  tabs: { body: 'Cuerpo', hair: 'Cabello', clothes: 'Ropa', shoes: 'Calzado', acc: 'Accesorios', extras: 'Extras', face: 'Cara' },
  random: 'Aleatorio', bodyK: 'Tipo', hairK: 'Peinado', hairColorK: 'Color del cabello', topK: 'Parte de arriba', topColorK: 'Color de arriba', bottomK: 'Parte de abajo', bottomColorK: 'Color de abajo',
  shoesK: 'Zapatos', shoeColorK: 'Color de zapatos', headK: 'En la cabeza', backK: 'Espalda', handK: 'En la mano', fxK: 'Efectos', accentK: 'Color de detalles', eyesK: 'Ojos',
  bodies: { hombre: 'Hombre', mujer: 'Mujer', alien: 'Extraterrestre', robot: 'Robot', felino: 'Felino' },
  hairs: { corto: 'Corto', rapado: 'Rapado', rizado: 'Rizado', afro: 'Afro', mohicano: 'Mohicano', largo: 'Largo', melena: 'Melena', coleta: 'Coleta', mono: 'Moño', trenzas: 'Trenzas', ninguno: 'Sin cabello' },
  tops: { hoodie: 'Hoodie', tee: 'Camiseta', chaqueta: 'Chaqueta', traje: 'Traje', vestido: 'Vestido', deportiva: 'Deportiva', sueter: 'Suéter', esqueleto: 'Esqueleto' },
  bottoms: { pantalon: 'Pantalón', jogger: 'Jogger', shorts: 'Shorts', falda: 'Falda' },
  shoes: { tenis: 'Tenis', botas: 'Botas', tacones: 'Tacones', sandalias: 'Sandalias', descalzo: 'Descalzo' },
  heads: { none: 'Nada', goggles: 'Gafas BRUNO', gafas: 'Gafas de sol', lentes: 'Lentes', cap: 'Gorra', gorro: 'Gorro de lana', copa: 'Sombrero de copa', headphones: 'Audífonos', crown: 'Corona', halo: 'Aureola', flor: 'Flor', lazo: 'Lazo', cuernos: 'Cuernos', antenas: 'Antenas' },
  backs: { none: 'Nada', capa: 'Capa', mochila: 'Mochila', cola: 'Cola', propulsor: 'Propulsor' },
  hands: { none: 'Nada', globo: 'Globo', bolsa: 'Bolsa BRUNO', cafe: 'Café', celular: 'Celular', helado: 'Helado' },
  fxs: { none: 'Ninguno', brillos: 'Brillos', burbujas: 'Burbujas', estrellas: 'Estrellas' },
};
STRINGS_EN.look = {
  tabs: { body: 'Body', hair: 'Hair', clothes: 'Clothes', shoes: 'Shoes', acc: 'Accessories', extras: 'Extras', face: 'Face' },
  random: 'Random', bodyK: 'Type', hairK: 'Hairstyle', hairColorK: 'Hair colour', topK: 'Top', topColorK: 'Top colour', bottomK: 'Bottom', bottomColorK: 'Bottom colour',
  shoesK: 'Shoes', shoeColorK: 'Shoe colour', headK: 'On your head', backK: 'Back', handK: 'In your hand', fxK: 'Effects', accentK: 'Detail colour', eyesK: 'Eyes',
  bodies: { hombre: 'Man', mujer: 'Woman', alien: 'Alien', robot: 'Robot', felino: 'Feline' },
  hairs: { corto: 'Short', rapado: 'Buzz cut', rizado: 'Curly', afro: 'Afro', mohicano: 'Mohawk', largo: 'Long', melena: 'Bob', coleta: 'Ponytail', mono: 'Bun', trenzas: 'Braids', ninguno: 'Bald' },
  tops: { hoodie: 'Hoodie', tee: 'T-shirt', chaqueta: 'Jacket', traje: 'Suit', vestido: 'Dress', deportiva: 'Jersey', sueter: 'Sweater', esqueleto: 'Tank top' },
  bottoms: { pantalon: 'Trousers', jogger: 'Joggers', shorts: 'Shorts', falda: 'Skirt' },
  shoes: { tenis: 'Sneakers', botas: 'Boots', tacones: 'Heels', sandalias: 'Sandals', descalzo: 'Barefoot' },
  heads: { none: 'None', goggles: 'BRUNO goggles', gafas: 'Sunglasses', lentes: 'Glasses', cap: 'Cap', gorro: 'Beanie', copa: 'Top hat', headphones: 'Headphones', crown: 'Crown', halo: 'Halo', flor: 'Flower', lazo: 'Bow', cuernos: 'Horns', antenas: 'Antennae' },
  backs: { none: 'None', capa: 'Cape', mochila: 'Backpack', cola: 'Tail', propulsor: 'Jetpack' },
  hands: { none: 'None', globo: 'Balloon', bolsa: 'BRUNO bag', cafe: 'Coffee', celular: 'Phone', helado: 'Ice cream' },
  fxs: { none: 'None', brillos: 'Sparkles', burbujas: 'Bubbles', estrellas: 'Stars' },
};
STRINGS_PT.look = {
  ...STRINGS_ES.look,
  tabs: { body: 'Corpo', hair: 'Cabelo', clothes: 'Roupa', shoes: 'Calçado', acc: 'Acessórios', extras: 'Extras', face: 'Rosto' },
  random: 'Aleatório', bodyK: 'Tipo', hairK: 'Penteado', hairColorK: 'Cor do cabelo', topK: 'Parte de cima', topColorK: 'Cor de cima', bottomK: 'Parte de baixo', bottomColorK: 'Cor de baixo',
  shoesK: 'Sapatos', shoeColorK: 'Cor dos sapatos', headK: 'Na cabeça', backK: 'Costas', handK: 'Na mão', fxK: 'Efeitos', accentK: 'Cor dos detalhes', eyesK: 'Olhos',
  bodies: { hombre: 'Homem', mujer: 'Mulher', alien: 'Alienígena', robot: 'Robô', felino: 'Felino' },
  hairs: { corto: 'Curto', rapado: 'Raspado', rizado: 'Cacheado', afro: 'Black power', mohicano: 'Moicano', largo: 'Longo', melena: 'Chanel', coleta: 'Rabo de cavalo', mono: 'Coque', trenzas: 'Tranças', ninguno: 'Careca' },
  tops: { hoodie: 'Moletom', tee: 'Camiseta', chaqueta: 'Jaqueta', traje: 'Terno', vestido: 'Vestido', deportiva: 'Camisa esportiva', sueter: 'Suéter', esqueleto: 'Regata' },
  bottoms: { pantalon: 'Calça', jogger: 'Jogger', shorts: 'Short', falda: 'Saia' },
  shoes: { tenis: 'Tênis', botas: 'Botas', tacones: 'Salto', sandalias: 'Sandálias', descalzo: 'Descalço' },
  heads: { none: 'Nada', goggles: 'Óculos BRUNO', gafas: 'Óculos de sol', lentes: 'Óculos', cap: 'Boné', gorro: 'Gorro', copa: 'Cartola', headphones: 'Fones', crown: 'Coroa', halo: 'Auréola', flor: 'Flor', lazo: 'Laço', cuernos: 'Chifres', antenas: 'Antenas' },
  backs: { none: 'Nada', capa: 'Capa', mochila: 'Mochila', cola: 'Cauda', propulsor: 'Propulsor' },
  hands: { none: 'Nada', globo: 'Balão', bolsa: 'Sacola BRUNO', cafe: 'Café', celular: 'Celular', helado: 'Sorvete' },
  fxs: { none: 'Nenhum', brillos: 'Brilhos', burbujas: 'Bolhas', estrellas: 'Estrelas' },
};
STRINGS_GN.look = {
  ...STRINGS_ES.look,
  tabs: { body: 'Tete', hair: 'Áva', clothes: 'Ao', shoes: 'Sapatu', acc: 'Mba\'e moĩmbyrã', extras: 'Hetave', face: 'Tova' },
  random: 'Oimeraẽva',
};

STRINGS_ES.flyUp = 'Subir'; STRINGS_ES.flyDown = 'Bajar'; STRINGS_ES.flyTitle = 'Volar';
STRINGS_EN.flyUp = 'Up'; STRINGS_EN.flyDown = 'Down'; STRINGS_EN.flyTitle = 'Fly';
STRINGS_PT.flyUp = 'Subir'; STRINGS_PT.flyDown = 'Descer'; STRINGS_PT.flyTitle = 'Voar';
STRINGS_GN.flyUp = 'Jupi'; STRINGS_GN.flyDown = 'Guejy'; STRINGS_GN.flyTitle = 'Veve';

STRINGS_ES.autoDay = 'Día y noche reales'; STRINGS_ES.autoDayOn = 'Día y noche reales: claro de 6:00 a 19:00, oscuro de noche'; STRINGS_ES.autoDayOff = 'Día y noche manual';
STRINGS_EN.autoDay = 'Real day & night'; STRINGS_EN.autoDayOn = 'Real day & night: light 6:00–19:00, dark at night'; STRINGS_EN.autoDayOff = 'Manual day & night';
STRINGS_PT.autoDay = 'Dia e noite reais'; STRINGS_PT.autoDayOn = 'Dia e noite reais: claro das 6:00 às 19:00, escuro à noite'; STRINGS_PT.autoDayOff = 'Dia e noite manual';
STRINGS_GN.autoDay = 'Ára ha pyhare añetegua'; STRINGS_GN.autoDayOn = 'Ára ha pyhare: hesakã 6:00 guive 19:00 peve'; STRINGS_GN.autoDayOff = 'Ára ha pyhare nde poguýpe';

STRINGS_ES.joinAdTitle = 'Crea tu perfil en BRUNO'; STRINGS_ES.joinAdCta = 'Crear perfil o iniciar sesión';
STRINGS_EN.joinAdTitle = 'Create your BRUNO profile'; STRINGS_EN.joinAdCta = 'Sign up or log in';
STRINGS_PT.joinAdTitle = 'Crie seu perfil no BRUNO'; STRINGS_PT.joinAdCta = 'Criar perfil ou entrar';
STRINGS_GN.joinAdTitle = 'Ejapo ne perfil BRUNO-pe'; STRINGS_GN.joinAdCta = 'Ejapo perfil térã eike';
STRINGS_ES.looseShelf = 'Productos sueltos'; STRINGS_ES.free = 'Gratis';
STRINGS_EN.looseShelf = 'Single products'; STRINGS_EN.free = 'Free';
STRINGS_PT.looseShelf = 'Produtos avulsos'; STRINGS_PT.free = 'Grátis';
STRINGS_GN.looseShelf = "Mba'e ñemuha"; STRINGS_GN.free = 'Rei';

// ---------- cuerpos nuevos, variaciones y precio de los cuerpos premium ----------
Object.assign(STRINGS_ES.look.bodies, { oso: 'Oso', conejo: 'Conejo', dino: 'Dinosaurio', zombi: 'Zombi' });
Object.assign(STRINGS_EN.look.bodies, { oso: 'Bear', conejo: 'Bunny', dino: 'Dinosaur', zombi: 'Zombie' });
Object.assign(STRINGS_PT.look.bodies, { oso: 'Urso', conejo: 'Coelho', dino: 'Dinossauro', zombi: 'Zumbi' });
STRINGS_ES.look.variantK = 'Variación'; STRINGS_EN.look.variantK = 'Variation'; STRINGS_PT.look.variantK = 'Variação';
STRINGS_ES.look.variants = { normal: 'Normal', atletico: 'Atlético', robusto: 'Robusto', nino: 'Niño', atletica: 'Atlética', curvy: 'Curvy', nina: 'Niña',
  clasico: 'Clásico', ciclope: 'Cíclope', cornudo: 'Con cuernos', pulpo: 'Pulpo', androide: 'Androide', retro: 'Retro', mecha: 'Mecha',
  gato: 'Gato', tigre: 'Tigre', leon: 'León', pantera: 'Pantera', pardo: 'Pardo', panda: 'Panda', polar: 'Polar', koala: 'Koala',
  blanco: 'Clásico', orejon: 'Orejas caídas', liebre: 'Liebre', conejito: 'Conejito', rex: 'Rex', tricera: 'Tricerátops', estego: 'Estegosaurio', raptor: 'Raptor',
  momia: 'Momia', calavera: 'Calavera', vampiro: 'Vampiro' };
STRINGS_EN.look.variants = { normal: 'Regular', atletico: 'Athletic', robusto: 'Sturdy', nino: 'Kid', atletica: 'Athletic', curvy: 'Curvy', nina: 'Kid',
  clasico: 'Classic', ciclope: 'Cyclops', cornudo: 'Horned', pulpo: 'Octopus', androide: 'Android', retro: 'Retro', mecha: 'Mecha',
  gato: 'Cat', tigre: 'Tiger', leon: 'Lion', pantera: 'Panther', pardo: 'Brown', panda: 'Panda', polar: 'Polar', koala: 'Koala',
  blanco: 'Classic', orejon: 'Lop ears', liebre: 'Hare', conejito: 'Bunny kid', rex: 'Rex', tricera: 'Triceratops', estego: 'Stegosaurus', raptor: 'Raptor',
  momia: 'Mummy', calavera: 'Skull', vampiro: 'Vampire' };
STRINGS_PT.look.variants = { ...STRINGS_ES.look.variants, atletico: 'Atlético', nino: 'Criança', nina: 'Criança', cornudo: 'Com chifres', pulpo: 'Polvo', gato: 'Gato', leon: 'Leão', pardo: 'Pardo', orejon: 'Orelhas caídas', liebre: 'Lebre', conejito: 'Coelhinho', momia: 'Múmia', calavera: 'Caveira' };
STRINGS_ES.look.free = 'Gratis'; STRINGS_EN.look.free = 'Free'; STRINGS_PT.look.free = 'Grátis';
STRINGS_ES.look.owned = 'Tuyo'; STRINGS_EN.look.owned = 'Yours'; STRINGS_PT.look.owned = 'Seu';
STRINGS_ES.look.priceNote = (p) => `Hombre y mujer son gratis. Los demás cuerpos cuestan US$${p} cada uno (para siempre, con todas sus variaciones). Pruébalos aquí; al guardar te pedimos la compra.`;
STRINGS_EN.look.priceNote = (p) => `Man and woman are free. Every other body costs US$${p} (yours forever, with all its variations). Try them here; we ask for the purchase when you save.`;
STRINGS_PT.look.priceNote = (p) => `Homem e mulher são grátis. Os outros corpos custam US$${p} cada (para sempre, com todas as variações). Experimente aqui; ao salvar pedimos a compra.`;
STRINGS_ES.look.preview = 'Vista previa'; STRINGS_EN.look.preview = 'Preview'; STRINGS_PT.look.preview = 'Prévia';
STRINGS_GN.look.variants = STRINGS_ES.look.variants; STRINGS_GN.look.variantK = STRINGS_ES.look.variantK; STRINGS_GN.look.free = 'Rei'; STRINGS_GN.look.owned = STRINGS_ES.look.owned; STRINGS_GN.look.priceNote = STRINGS_ES.look.priceNote; STRINGS_GN.look.preview = STRINGS_ES.look.preview;

// ---------- locales en renta y gran inauguración ----------
Object.assign(STRINGS_ES, { forRent: 'EN RENTA', yourStore: 'Tu local aquí · BRUNO B-Mall', tapToRent: 'Toca para saber más', signRent: 'DISPONIBLE · EN RENTA', inaugurate: '¡GRAN INAUGURACIÓN!' });
Object.assign(STRINGS_EN, { forRent: 'FOR RENT', yourStore: 'Your store here · BRUNO B-Mall', tapToRent: 'Tap to learn more', signRent: 'AVAILABLE · FOR RENT', inaugurate: 'GRAND OPENING!' });
Object.assign(STRINGS_PT, { forRent: 'PARA ALUGAR', yourStore: 'Sua loja aqui · BRUNO B-Mall', tapToRent: 'Toque para saber mais', signRent: 'DISPONÍVEL · PARA ALUGAR', inaugurate: 'GRANDE INAUGURAÇÃO!' });
Object.assign(STRINGS_GN, { forRent: 'OÑEMOMBA\'APOVA', yourStore: 'Ne tenda ko\'ápe · BRUNO B-Mall', tapToRent: 'Ejopy eikuaave hag̃ua', signRent: 'OĨ · OÑEMOMBA\'APOVA', inaugurate: '¡JEIPE\'A GUASU!' });
STRINGS_ES.cafeSign = 'CAFÉ BRUNO'; STRINGS_EN.cafeSign = 'BRUNO CAFÉ'; STRINGS_PT.cafeSign = 'CAFÉ BRUNO'; STRINGS_GN.cafeSign = 'KAFE BRUNO';
STRINGS_ES.artSign = 'ARTE · BRUNO'; STRINGS_EN.artSign = 'ART · BRUNO'; STRINGS_PT.artSign = 'ARTE · BRUNO'; STRINGS_GN.artSign = 'ARTE · BRUNO';

// ---------- historias de los visitantes simulados (demo) ----------
STRINGS_ES.stories = {
  couple: ['¿Vamos por un helado? 🍦', 'Mira esa tienda, te encantaría 😍', 'Este es nuestro lugar favorito ❤️', '¿Te acuerdas de nuestra primera cita aquí?'],
  coupleB: ['¡Sí, vamos! 😊', 'Te quiero 💕', 'Contigo todo es mejor ❤️', 'Jaja, claro que me acuerdo 🥰'],
  argueA: ['¡Siempre llegas tarde! 😤', '¡Te dije que era en el piso 2!', '¡Otra vez gastaste todo! 💸', '¡No me estás escuchando!'],
  argueB: ['¡Eso no es cierto! 😠', '¡Tú tampoco me avisaste!', 'Era una oferta, ¿ok? 🙄', '¡Sí te escucho!'],
  argueEnd: ['Hablamos en casa… 😒', 'Está bien, perdón 😔', 'Ya, vamos por un café ☕'],
  kid: ['¡Papá, quiero un helado! 🍦', '¡Mira, una fuente! ⛲', '¡Quiero ese juguete! 🧸', '¿Podemos ir al parque? 🌳'],
  parent: ['¡Claro que sí, mi amor! ❤️', 'Después de las compras 😄', 'Bueno, pero solo uno 😉', '¡Vamos todos juntos!'],
  friends: ['¡Jajaja no puede ser! 😂', '¿Vieron las ofertas del piso 3? 🛍️', 'Esto hay que subirlo a BRUNO 📲', '¡Qué buen plan! 🙌'],
  selfie: ['¡Foto para BRUNO! 📸', '¡Todos sonrían! 🤳'],
  propose: ['¿Te casarías conmigo? 💍'],
  yes: ['¡¡Sí!! 😭❤️', '¡Sí, mil veces sí! 💍'],
  guard: ['Buenas tardes 👮', 'Todo en orden por aquí', '¿Le puedo ayudar en algo?'],
  clean: ['¡Cuidado, piso mojado! ⚠️', 'Ya casi termino aquí 🧽'],
  delivery: ['¡Domicilio! 📦', 'Pedido para la tienda 📦', '¡Voy con prisa! 🛵'],
  barista: ['¡Café recién hecho! ☕', '¿Un capuchino? ☕', '¡El especial de hoy! 🥐'],
  music: ['🎵 ¡Una para el B-Mall! 🎶', '🎸 ¡Gracias por escuchar!'],
};
STRINGS_EN.stories = {
  couple: ['Ice cream? 🍦', 'Look at that store, you\'d love it 😍', 'This is our favorite place ❤️', 'Remember our first date here?'],
  coupleB: ['Yes, let\'s go! 😊', 'Love you 💕', 'Everything is better with you ❤️', 'Haha, of course I do 🥰'],
  argueA: ['You\'re always late! 😤', 'I told you it was floor 2!', 'You spent it all again! 💸', 'You\'re not listening!'],
  argueB: ['That\'s not true! 😠', 'You didn\'t tell me either!', 'It was a sale, ok? 🙄', 'I am listening!'],
  argueEnd: ['We\'ll talk at home… 😒', 'Ok, I\'m sorry 😔', 'Fine, let\'s get a coffee ☕'],
  kid: ['Dad, I want ice cream! 🍦', 'Look, a fountain! ⛲', 'I want that toy! 🧸', 'Can we go to the park? 🌳'],
  parent: ['Of course, sweetie! ❤️', 'After shopping 😄', 'Ok, but just one 😉', 'Let\'s all go together!'],
  friends: ['Hahaha no way! 😂', 'Did you see the floor 3 deals? 🛍️', 'This goes on BRUNO 📲', 'Great plan! 🙌'],
  selfie: ['Photo for BRUNO! 📸', 'Everybody smile! 🤳'],
  propose: ['Will you marry me? 💍'],
  yes: ['Yes!! 😭❤️', 'Yes, a thousand times yes! 💍'],
  guard: ['Good afternoon 👮', 'All good around here', 'Can I help you?'],
  clean: ['Careful, wet floor! ⚠️', 'Almost done here 🧽'],
  delivery: ['Delivery! 📦', 'Order for the store 📦', 'In a hurry! 🛵'],
  barista: ['Fresh coffee! ☕', 'A cappuccino? ☕', 'Today\'s special! 🥐'],
  music: ['🎵 One for the B-Mall! 🎶', '🎸 Thanks for listening!'],
};
STRINGS_PT.stories = STRINGS_ES.stories; STRINGS_GN.stories = STRINGS_ES.stories;

// ---------- afuera: calles, parqueadero y salida ----------
Object.assign(STRINGS_ES, { carOnly: 'Solo puedes ingresar con un auto 🚗', parking: 'PARQUEADERO', carsOnlySign: '🚗 Solo vehículos', exitStreet: '🚶 SALIDA · CALLE' });
Object.assign(STRINGS_EN, { carOnly: 'You can only go in by car 🚗', parking: 'PARKING', carsOnlySign: '🚗 Vehicles only', exitStreet: '🚶 EXIT · STREET' });
Object.assign(STRINGS_PT, { carOnly: 'Só é possível entrar de carro 🚗', parking: 'ESTACIONAMENTO', carsOnlySign: '🚗 Só veículos', exitStreet: '🚶 SAÍDA · RUA' });
Object.assign(STRINGS_GN, { carOnly: 'Ikatu eike mba\'yrumýipe añoite 🚗', parking: 'PARQUEADERO', carsOnlySign: '🚗 Mba\'yrumýi añoite', exitStreet: '🚶 SÉ · TAPE' });
