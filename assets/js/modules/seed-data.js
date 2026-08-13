export const DEFAULT_SETTINGS = {
  site_nome: 'Cartoon Lanches',
  site_subtitulo: 'Menu Digital',
  site_tel: '(62) 9 8618-0709',
  site_whatsapp: '5562986180709',
  site_url_base: '',
  whatsapp_msg: 'Olá! Gostaria de fazer meu pedido.',
  endereco: '',
  horario_funcionamento: '',
  taxa_entrega: 0,
  cor_principal: '#D0021B',
  cor_secundaria: '#1A7A3C',
  texto_rodape: 'Cartoon Lanches',
  logo_url: '',
};

export const DEFAULT_CATEGORIES = [
  { id: 1, nome: 'Lanches', slug: 'lanches', icone: '🍔', ativo: true, ordem: 1 },
  { id: 2, nome: 'Cremes', slug: 'cremes', icone: '🍨', ativo: true, ordem: 2 },
  { id: 3, nome: 'Sucos', slug: 'sucos', icone: '🥤', ativo: true, ordem: 3 },
  { id: 4, nome: 'Refrigerantes', slug: 'refri', icone: '🥤', ativo: true, ordem: 4 },
];

export const DEFAULT_PRODUCTS = [
  { id: 1, id_categoria: 1, nome: 'Misto Quente', slug: 'misto-quente', preco: 15, ingredientes: 'Presunto - queijo', imagem: '', destaque: false, disponivel: true, ordem: 1 },
  { id: 2, id_categoria: 1, nome: 'Bauru', slug: 'bauru', preco: 16, ingredientes: 'Presunto - queijo - tomate - alface', imagem: '', destaque: false, disponivel: true, ordem: 2 },
  { id: 3, id_categoria: 1, nome: 'Bauru Especial', slug: 'bauru-especial', preco: 18, ingredientes: 'Presunto - queijo - salsicha - tomate - alface - milho', imagem: '', destaque: false, disponivel: true, ordem: 3 },
  { id: 4, id_categoria: 1, nome: 'Cartoon X Americano', slug: 'cartoon-x-americano', preco: 20, ingredientes: 'Presunto - queijo - salsicha - ovo - tomate - alface - milho - abacaxi - batata palha', imagem: '', destaque: false, disponivel: true, ordem: 4 },
  { id: 5, id_categoria: 1, nome: 'Cartoon X Simples', slug: 'cartoon-x-simples', preco: 22, ingredientes: 'Hambúrguer - presunto - queijo - salsicha - tomate - alface - milho - abacaxi - batata palha', imagem: '', destaque: false, disponivel: true, ordem: 5 },
  { id: 6, id_categoria: 1, nome: 'Cartoon X Especial', slug: 'cartoon-x-especial', preco: 24, ingredientes: 'Hambúrguer - presunto - queijo - salsicha - ovo - tomate - alface - milho - abacaxi - batata palha', imagem: '', destaque: false, disponivel: true, ordem: 6 },
  { id: 7, id_categoria: 1, nome: 'Cartoon X Bacon', slug: 'cartoon-x-bacon', preco: 26, ingredientes: 'Hambúrguer - presunto - queijo - salsicha - bacon - tomate - alface - milho - abacaxi - batata palha', imagem: '', destaque: false, disponivel: true, ordem: 7 },
  { id: 8, id_categoria: 1, nome: 'Cartoon X Tudo', slug: 'cartoon-x-tudo', preco: 28, ingredientes: 'Hambúrguer - presunto - queijo - salsicha - bacon - ovo - tomate - alface - milho - abacaxi - batata palha', imagem: '', destaque: false, disponivel: true, ordem: 8 },
  { id: 9, id_categoria: 1, nome: 'Cartoon X A Moda', slug: 'cartoon-x-a-moda', preco: 32, ingredientes: '2 hambúrgueres - 2 ovos - presunto - queijo - salsicha - bacon - tomate - alface - milho - abacaxi - batata palha', imagem: '', destaque: true, disponivel: true, ordem: 9 },
  { id: 10, id_categoria: 1, nome: 'Cartoon X Frango', slug: 'cartoon-x-frango', preco: 24, ingredientes: 'Filé de frango - presunto - queijo - salsicha - ovo - tomate - alface - milho - abacaxi - batata palha', imagem: '', destaque: false, disponivel: true, ordem: 10 },
  { id: 11, id_categoria: 1, nome: 'Cartoon X Frango Simples', slug: 'cartoon-x-frango-simples', preco: 22, ingredientes: 'Filé de frango - presunto - queijo - salsicha - tomate - alface - milho - abacaxi - batata palha', imagem: '', destaque: false, disponivel: true, ordem: 11 },
  { id: 12, id_categoria: 1, nome: 'Cartoon X Frango Especial', slug: 'cartoon-x-frango-especial', preco: 28, ingredientes: 'Filé de frango - presunto - queijo - salsicha - bacon - ovo - tomate - alface - milho - abacaxi - batata palha', imagem: '', destaque: false, disponivel: true, ordem: 12 },
  { id: 13, id_categoria: 1, nome: 'Cartoon A Moda Frango', slug: 'cartoon-a-moda-frango', preco: 32, ingredientes: '2 filés de frango - 2 ovos - presunto - queijo - salsicha - bacon - tomate - alface - milho - abacaxi - batata palha', imagem: '', destaque: true, disponivel: true, ordem: 13 },

  { id: 14, id_categoria: 2, nome: 'Creme de Maracujá', slug: 'creme-de-maracuja', preco: 15, ingredientes: '', imagem: '', destaque: false, disponivel: true, ordem: 1 },
  { id: 15, id_categoria: 2, nome: 'Creme de Morango', slug: 'creme-de-morango', preco: 15, ingredientes: '', imagem: '', destaque: false, disponivel: true, ordem: 2 },
  { id: 16, id_categoria: 2, nome: 'Creme de Acerola', slug: 'creme-de-acerola', preco: 15, ingredientes: '', imagem: '', destaque: false, disponivel: true, ordem: 3 },
  { id: 17, id_categoria: 2, nome: 'Creme de Cupuaçu', slug: 'creme-de-cupuacu', preco: 15, ingredientes: '', imagem: '', destaque: false, disponivel: true, ordem: 4 },
  { id: 18, id_categoria: 2, nome: 'Creme de Abacaxi', slug: 'creme-de-abacaxi', preco: 15, ingredientes: '', imagem: '', destaque: false, disponivel: true, ordem: 5 },
  { id: 19, id_categoria: 2, nome: 'Creme de Cajá', slug: 'creme-de-caja', preco: 15, ingredientes: '', imagem: '', destaque: false, disponivel: true, ordem: 6 },
  { id: 20, id_categoria: 2, nome: 'Açaí', slug: 'acai', preco: 15, ingredientes: '', imagem: '', destaque: true, disponivel: true, ordem: 7 },

  { id: 21, id_categoria: 3, nome: 'Suco de Maracujá', slug: 'suco-de-maracuja', preco: 12, ingredientes: '', imagem: '', destaque: false, disponivel: true, ordem: 1 },
  { id: 22, id_categoria: 3, nome: 'Suco de Morango', slug: 'suco-de-morango', preco: 12, ingredientes: '', imagem: '', destaque: false, disponivel: true, ordem: 2 },
  { id: 23, id_categoria: 3, nome: 'Suco de Acerola', slug: 'suco-de-acerola', preco: 12, ingredientes: '', imagem: '', destaque: false, disponivel: true, ordem: 3 },
  { id: 24, id_categoria: 3, nome: 'Suco de Cupuaçu', slug: 'suco-de-cupuacu', preco: 12, ingredientes: '', imagem: '', destaque: false, disponivel: true, ordem: 4 },
  { id: 25, id_categoria: 3, nome: 'Suco de Abacaxi', slug: 'suco-de-abacaxi', preco: 12, ingredientes: '', imagem: '', destaque: false, disponivel: true, ordem: 5 },
  { id: 26, id_categoria: 3, nome: 'Suco de Cajá', slug: 'suco-de-caja', preco: 12, ingredientes: '', imagem: '', destaque: false, disponivel: true, ordem: 6 },
  { id: 27, id_categoria: 3, nome: 'Suco de Uva', slug: 'suco-de-uva', preco: 12, ingredientes: '', imagem: '', destaque: false, disponivel: true, ordem: 7 },

  { id: 28, id_categoria: 4, nome: 'Refrigerante Lata', slug: 'refrigerante-lata', preco: 7, ingredientes: '', imagem: '', destaque: false, disponivel: true, ordem: 1 },
  { id: 29, id_categoria: 4, nome: 'Refrigerante 1 Litro', slug: 'refrigerante-1-litro', preco: 10, ingredientes: '', imagem: '', destaque: false, disponivel: true, ordem: 2 },
  { id: 30, id_categoria: 4, nome: 'Refrigerante 2 Litros', slug: 'refrigerante-2-litros', preco: 15, ingredientes: '', imagem: '', destaque: false, disponivel: true, ordem: 3 },
];
