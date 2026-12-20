import { describe, expect, it } from 'vitest';
import {
  CHAVE_ARMAZENAMENTO,
  MENSAGEM_ILEGIVEL,
  carregarConfiguracao,
  configuracaoPadrao,
  decidirGrupo,
  desfazerGrupo,
  desfazerInativo,
  guardarUltimaLista,
  marcarInativo,
  registrarCandidatosVistos,
  salvarConfiguracao,
} from '../../src/config/armazenamento';
import type { ConfiguracaoComprador } from '../../src/regras/tipos';
import { PARAMETROS_PADRAO } from '../../src/regras/tipos';
import { StorageFalso } from '../apoio/storage-falso';

describe('configuração salva no aparelho', () => {
  it('usa a chave versionada planejador-compras:v1', () => {
    expect(CHAVE_ARMAZENAMENTO).toBe('planejador-compras:v1');
  });

  it('sem a chave, carrega a configuração padrão', () => {
    const storage = new StorageFalso();
    const resultado = carregarConfiguracao(storage);
    expect(resultado.ilegivel).toBe(false);
    expect(resultado.config).toEqual({
      versao: 1,
      parametros: { ...PARAMETROS_PADRAO },
      registros: [],
      grupos: [],
      inativos: [],
      candidatosVistos: [],
    });
    expect(resultado.config).toEqual(configuracaoPadrao());
  });

  it('salvar e carregar devolve a mesma configuração', () => {
    const storage = new StorageFalso();
    const config = configuracaoPadrao();
    config.parametros.coberturaSemanas = 4;
    config.registros.push({ produtoId: '1001', embalagem: 6, canal: 'distribuidor' });
    config.grupos.push({
      id: 'g1',
      tipo: 'mesmo_produto',
      membros: ['1020', '1021'],
      principal: '1021',
      decididoEm: '2026-12-20',
    });
    config.inativos.push({ produtoId: '1020', decididoEm: '2026-12-20' });
    config.ultimaLista = {
      geradaEm: '2026-12-13',
      itens: [{ produtoId: '1001', descricao: 'REFRIG. MARCAF COLA LATA 350ML', quantidade: 24 }],
    };
    config.candidatosVistos = ['1018|1019'];

    expect(salvarConfiguracao(storage, config)).toBe(true);
    expect(storage.getItem(CHAVE_ARMAZENAMENTO)).not.toBeNull();

    const resultado = carregarConfiguracao(storage);
    expect(resultado.ilegivel).toBe(false);
    expect(resultado.config).toEqual(config);
  });

  it('JSON corrompido não é lido, não é regravado e mostra a mensagem', () => {
    const storage = new StorageFalso();
    storage.setItem(CHAVE_ARMAZENAMENTO, '{isto não é json');
    const gravacoesAntes = storage.gravacoes;

    const resultado = carregarConfiguracao(storage);

    expect(resultado.ilegivel).toBe(true);
    expect(resultado.erro).toBe(
      'Não consegui ler as configurações salvas neste aparelho. Importe um backup ou continue com as configurações padrão.',
    );
    expect(MENSAGEM_ILEGIVEL).toBe(resultado.erro);
    expect(resultado.config).toEqual(configuracaoPadrao());
    expect(storage.gravacoes).toBe(gravacoesAntes);
    expect(storage.getItem(CHAVE_ARMAZENAMENTO)).toBe('{isto não é json');
  });

  it('versão desconhecida também não é lida nem regravada', () => {
    const storage = new StorageFalso();
    const original = JSON.stringify({ ...configuracaoPadrao(), versao: 99 });
    storage.setItem(CHAVE_ARMAZENAMENTO, original);
    const gravacoesAntes = storage.gravacoes;

    const resultado = carregarConfiguracao(storage);

    expect(resultado.ilegivel).toBe(true);
    expect(resultado.erro).toBe(MENSAGEM_ILEGIVEL);
    expect(storage.gravacoes).toBe(gravacoesAntes);
    expect(storage.getItem(CHAVE_ARMAZENAMENTO)).toBe(original);
  });

  it('armazenamento indisponível devolve o padrão e avisa', () => {
    const storageQuebrado = {
      getItem() {
        throw new Error('bloqueado');
      },
      setItem() {
        throw new Error('bloqueado');
      },
    };
    const resultado = carregarConfiguracao(storageQuebrado);
    expect(resultado.ilegivel).toBe(false);
    expect(resultado.indisponivel).toBe(true);
    expect(resultado.config).toEqual(configuracaoPadrao());
    expect(salvarConfiguracao(storageQuebrado, configuracaoPadrao())).toBe(false);
  });
});

// ---------- Decisões sobre grupos e inativos (FR-020) ----------

describe('decidirGrupo', () => {
  const DATA = '2026-12-20';

  function configComGrupo(): ConfiguracaoComprador {
    const config = configuracaoPadrao();
    config.grupos.push({ id: 'g1', tipo: 'mesmo_produto', membros: ['1020', '1021'], principal: '1021', decididoEm: '2026-12-13' });
    return config;
  }

  function ok(resultado: ReturnType<typeof decidirGrupo>): ConfiguracaoComprador {
    if (!('config' in resultado)) throw new Error(resultado.erro);
    return resultado.config;
  }

  it('mesmo produto cria um grupo com o principal escolhido e a data da decisão', () => {
    const config = ok(decidirGrupo(configuracaoPadrao(), { tipo: 'mesmo_produto', membros: ['1022', '1023'], principal: '1022' }, DATA));
    expect(config.grupos).toEqual([{ id: 'g1', tipo: 'mesmo_produto', membros: ['1022', '1023'], principal: '1022', decididoEm: DATA }]);
  });

  it('similar cria um grupo sem principal, mesmo que um seja informado', () => {
    const config = ok(decidirGrupo(configuracaoPadrao(), { tipo: 'similar', membros: ['1018', '1019'], principal: '1018' }, DATA));
    expect(config.grupos).toEqual([{ id: 'g1', tipo: 'similar', membros: ['1018', '1019'], decididoEm: DATA }]);
  });

  it('não relacionado só registra a decisão, e repetir o mesmo par não duplica', () => {
    const primeira = ok(decidirGrupo(configuracaoPadrao(), { tipo: 'nao_relacionado', membros: ['1001', '1002'] }, DATA));
    expect(primeira.grupos).toEqual([{ id: 'g1', tipo: 'nao_relacionado', membros: ['1001', '1002'], decididoEm: DATA }]);
    const repetida = ok(decidirGrupo(primeira, { tipo: 'nao_relacionado', membros: ['1002', '1001'] }, DATA));
    expect(repetida.grupos).toHaveLength(1);
  });

  it('um produto novo de uma família já agrupada entra no grupo existente', () => {
    const config = ok(decidirGrupo(configComGrupo(), { tipo: 'mesmo_produto', membros: ['1021', '1099'] }, DATA));
    expect(config.grupos).toEqual([
      { id: 'g1', tipo: 'mesmo_produto', membros: ['1020', '1021', '1099'], principal: '1021', decididoEm: DATA },
    ]);
  });

  it('ao entrar num grupo existente, o comprador pode trocar o principal', () => {
    const config = ok(decidirGrupo(configComGrupo(), { tipo: 'mesmo_produto', membros: ['1021', '1099'], principal: '1099' }, DATA));
    expect(config.grupos[0]).toMatchObject({ membros: ['1020', '1021', '1099'], principal: '1099' });
  });

  it('mesmo produto sem principal é recusado', () => {
    const resultado = decidirGrupo(configuracaoPadrao(), { tipo: 'mesmo_produto', membros: ['1022', '1023'] }, DATA);
    expect('erro' in resultado && resultado.erro).toMatch(/principal/);
  });

  it('o principal precisa ser um dos produtos do grupo', () => {
    const resultado = decidirGrupo(configuracaoPadrao(), { tipo: 'mesmo_produto', membros: ['1022', '1023'], principal: '1099' }, DATA);
    expect('erro' in resultado && resultado.erro).toMatch(/não é membro/);
  });

  it('menos de 2 produtos diferentes é recusado', () => {
    for (const membros of [['1022'], ['1022', '1022'], ['1022', ' ']]) {
      const resultado = decidirGrupo(configuracaoPadrao(), { tipo: 'similar', membros }, DATA);
      expect('erro' in resultado && resultado.erro).toBe('Escolha pelo menos 2 produtos diferentes para o grupo.');
    }
  });

  it('um produto que já está num grupo de outro tipo é recusado, com a orientação', () => {
    const resultado = decidirGrupo(configComGrupo(), { tipo: 'similar', membros: ['1021', '1099'] }, DATA);
    expect('erro' in resultado && resultado.erro).toBe(
      'Um destes produtos já está num grupo de mesmo produto. Desfaça esse grupo em Configurações antes de decidir.',
    );
  });

  it('dois produtos de grupos diferentes são recusados: não há como unir grupos', () => {
    const config = ok(decidirGrupo(configComGrupo(), { tipo: 'mesmo_produto', membros: ['1022', '1023'], principal: '1022' }, DATA));
    const resultado = decidirGrupo(config, { tipo: 'mesmo_produto', membros: ['1021', '1022'], principal: '1021' }, DATA);
    expect('erro' in resultado && resultado.erro).toMatch(/grupos diferentes/);
  });

  it('um grupo de mesmo produto não aceita um principal que está inativo', () => {
    const config = ok(marcarInativo(configuracaoPadrao(), '1022', DATA));
    const resultado = decidirGrupo(config, { tipo: 'mesmo_produto', membros: ['1022', '1023'], principal: '1022' }, DATA);
    expect('erro' in resultado && resultado.erro).toMatch(/inativo/);
  });

  it('os identificadores dos grupos não se repetem depois de desfazer um grupo', () => {
    let config = ok(decidirGrupo(configuracaoPadrao(), { tipo: 'similar', membros: ['a', 'b'] }, DATA));
    config = ok(decidirGrupo(config, { tipo: 'similar', membros: ['c', 'd'] }, DATA));
    config = ok(desfazerGrupo(config, 'g1'));
    config = ok(decidirGrupo(config, { tipo: 'similar', membros: ['e', 'f'] }, DATA));
    expect(config.grupos.map((grupo) => grupo.id)).toEqual(['g2', 'g3']);
  });

  it('não altera a configuração recebida', () => {
    const original = configComGrupo();
    const copia = structuredClone(original);
    decidirGrupo(original, { tipo: 'mesmo_produto', membros: ['1021', '1099'] }, DATA);
    expect(original).toEqual(copia);
  });
});

describe('desfazerGrupo', () => {
  it('remove a decisão, e o resto fica como estava', () => {
    const config = configuracaoPadrao();
    config.grupos.push(
      { id: 'g1', tipo: 'similar', membros: ['a', 'b'], decididoEm: '2026-12-13' },
      { id: 'g2', tipo: 'similar', membros: ['c', 'd'], decididoEm: '2026-12-13' },
    );
    const resultado = desfazerGrupo(config, 'g1');
    expect('config' in resultado && resultado.config.grupos.map((grupo) => grupo.id)).toEqual(['g2']);
  });

  it('um grupo que não existe devolve a mensagem', () => {
    expect(desfazerGrupo(configuracaoPadrao(), 'g9')).toEqual({ erro: 'Não encontrei esse grupo.' });
  });
});

describe('marcarInativo e desfazerInativo', () => {
  const DATA = '2026-12-20';

  it('marca o produto, uma vez só', () => {
    const primeira = marcarInativo(configuracaoPadrao(), '1020', DATA);
    if (!('config' in primeira)) throw new Error(primeira.erro);
    expect(primeira.config.inativos).toEqual([{ produtoId: '1020', decididoEm: DATA }]);
    const repetida = marcarInativo(primeira.config, '1020', '2026-12-27');
    expect('config' in repetida && repetida.config.inativos).toEqual([{ produtoId: '1020', decididoEm: DATA }]);
  });

  it('o principal de um grupo de mesmo produto não pode ser marcado como inativo', () => {
    const config = configuracaoPadrao();
    config.grupos.push({ id: 'g1', tipo: 'mesmo_produto', membros: ['1020', '1021'], principal: '1021', decididoEm: '2026-12-13' });
    const resultado = marcarInativo(config, '1021', DATA);
    expect('erro' in resultado && resultado.erro).toMatch(/principal de um grupo/);
    // O outro código do grupo pode: é o código morto.
    expect('config' in marcarInativo(config, '1020', DATA)).toBe(true);
  });

  it('desfazer devolve o produto às sugestões', () => {
    const marcado = marcarInativo(configuracaoPadrao(), '1020', DATA);
    if (!('config' in marcado)) throw new Error(marcado.erro);
    const resultado = desfazerInativo(marcado.config, '1020');
    expect('config' in resultado && resultado.config.inativos).toEqual([]);
  });
});

describe('lista anterior e candidatos já vistos', () => {
  it('guardarUltimaLista substitui a lista lembrada', () => {
    const config = configuracaoPadrao();
    const primeira = guardarUltimaLista(config, { geradaEm: '2026-12-06', itens: [{ produtoId: '1', descricao: 'A', quantidade: 2 }] });
    const segunda = guardarUltimaLista(primeira, { geradaEm: '2026-12-13', itens: [{ produtoId: '2', descricao: 'B', quantidade: 3 }] });
    expect(segunda.ultimaLista).toEqual({ geradaEm: '2026-12-13', itens: [{ produtoId: '2', descricao: 'B', quantidade: 3 }] });
    expect(config.ultimaLista).toBeUndefined();
  });

  it('registrarCandidatosVistos acrescenta só as chaves novas, sem repetir', () => {
    const config = { ...configuracaoPadrao(), candidatosVistos: ['1018|1019'] };
    const atualizada = registrarCandidatosVistos(config, ['1018|1019', '1020|1021', '1020|1021']);
    expect(atualizada.candidatosVistos).toEqual(['1018|1019', '1020|1021']);
  });

  it('sem nada novo, devolve a mesma configuração (nada a gravar)', () => {
    const config = { ...configuracaoPadrao(), candidatosVistos: ['1018|1019'] };
    expect(registrarCandidatosVistos(config, ['1018|1019'])).toBe(config);
    expect(registrarCandidatosVistos(config, [])).toBe(config);
  });
});
