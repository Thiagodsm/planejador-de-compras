import { describe, expect, it } from 'vitest';
import {
  carregarConfiguracao,
  configuracaoPadrao,
  gravarRegistro,
  removerRegistro,
  salvarConfiguracao,
} from '../../src/config/armazenamento';
import { validarRegistro } from '../../src/config/validacao';
import { gerarLista } from '../../src/regras/lista';
import type { ConfiguracaoComprador, RegistroProduto } from '../../src/regras/tipos';
import { entrada, produto } from '../apoio/entradas';
import { StorageFalso } from '../apoio/storage-falso';

function comRegistros(...registros: RegistroProduto[]): ConfiguracaoComprador {
  return { ...configuracaoPadrao(), registros };
}

function configDe(resultado: ReturnType<typeof gravarRegistro>): ConfiguracaoComprador {
  if ('erro' in resultado) throw new Error(resultado.erro);
  return resultado.config;
}

describe('RegistroProduto: validação (data-model)', () => {
  it('só o ID já é um registro válido; embalagem e reposição são opcionais', () => {
    expect(validarRegistro({ produtoId: '1008' })).toBeNull();
    expect(validarRegistro({ produtoId: '1008', embalagem: 6 })).toBeNull();
    expect(validarRegistro({ produtoId: '1018', reposicaoSemanas: 1.5 })).toBeNull();
    expect(validarRegistro({ produtoId: '1008', embalagem: 12, reposicaoSemanas: 2, canal: 'distribuidor' })).toBeNull();
  });

  it('embalagem: inteiro ≥ 1', () => {
    for (const invalida of [0, -6, 1.5, Number.NaN, Number.POSITIVE_INFINITY, '6']) {
      expect(validarRegistro({ produtoId: '1008', embalagem: invalida }), `embalagem ${String(invalida)}`).toBe(
        'Registro do produto 1008: a embalagem precisa ser um número inteiro, de 1 em diante.',
      );
    }
    expect(validarRegistro({ produtoId: '1008', embalagem: 1 })).toBeNull();
  });

  it('reposicaoSemanas: número > 0', () => {
    for (const invalida of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, '1,5']) {
      expect(validarRegistro({ produtoId: '1018', reposicaoSemanas: invalida }), `reposição ${String(invalida)}`).toBe(
        'Registro do produto 1018: a reposição precisa ser um número maior que zero.',
      );
    }
    expect(validarRegistro({ produtoId: '1018', reposicaoSemanas: 0.5 })).toBeNull();
  });

  it('US6: o canal é fornecedor, distribuidor ou atacadista, e pode ser o único campo do registro', () => {
    for (const canal of ['fornecedor', 'distribuidor', 'atacadista']) {
      expect(validarRegistro({ produtoId: '1001', canal }), canal).toBeNull();
    }
    for (const invalido of ['loja', 'a_definir', '', 'Distribuidor', 1, null]) {
      expect(validarRegistro({ produtoId: '1001', canal: invalido }), String(invalido)).toBe(
        'Registro do produto 1001: o canal precisa ser fornecedor, distribuidor ou atacadista.',
      );
    }
  });

  it('o ID é obrigatório', () => {
    expect(validarRegistro({ embalagem: 6 })).toBe('Todo registro por produto precisa ter o ID do produto.');
    expect(validarRegistro({ produtoId: '   ', embalagem: 6 })).toBe('Todo registro por produto precisa ter o ID do produto.');
  });
});

describe('gravarRegistro e removerRegistro', () => {
  it('grava um registro novo sem mexer na configuração de antes', () => {
    const antes = configuracaoPadrao();
    const depois = configDe(gravarRegistro(antes, { produtoId: '1008', embalagem: 6 }));
    expect(depois.registros).toEqual([{ produtoId: '1008', embalagem: 6 }]);
    expect(antes.registros).toEqual([]);
  });

  it('gravar de novo o mesmo produto troca o registro, sem duplicar', () => {
    const primeira = configDe(gravarRegistro(configuracaoPadrao(), { produtoId: '1008', embalagem: 6 }));
    const segunda = configDe(gravarRegistro(primeira, { produtoId: '1008', embalagem: 12, reposicaoSemanas: 2 }));
    expect(segunda.registros).toEqual([{ produtoId: '1008', embalagem: 12, reposicaoSemanas: 2 }]);
  });

  it('o registro novo vale por inteiro: o campo que não vem deixa de valer', () => {
    const com = comRegistros({ produtoId: '1008', embalagem: 6, reposicaoSemanas: 2 });
    const depois = configDe(gravarRegistro(com, { produtoId: '1008', reposicaoSemanas: 2 }));
    expect(depois.registros).toEqual([{ produtoId: '1008', reposicaoSemanas: 2 }]);
  });

  it('mantém os registros dos outros produtos, na mesma ordem', () => {
    const com = comRegistros({ produtoId: '1008', embalagem: 6 }, { produtoId: '1010', embalagem: 6 });
    const depois = configDe(gravarRegistro(com, { produtoId: '1018', reposicaoSemanas: 1.5 }));
    expect(depois.registros.map((r) => r.produtoId)).toEqual(['1008', '1010', '1018']);
    const trocado = configDe(gravarRegistro(depois, { produtoId: '1008', embalagem: 12 }));
    expect(trocado.registros.map((r) => r.produtoId)).toEqual(['1008', '1010', '1018']);
  });

  it('tira os espaços do ID e não guarda campos vazios', () => {
    const depois = configDe(gravarRegistro(configuracaoPadrao(), { produtoId: ' 1008 ', embalagem: 6, reposicaoSemanas: undefined }));
    expect(depois.registros).toHaveLength(1);
    expect(Object.keys(depois.registros[0]!)).toEqual(['produtoId', 'embalagem']);
    expect(depois.registros[0]!.produtoId).toBe('1008');
  });

  it('recusa o que a validação recusa e não muda nada', () => {
    const base = comRegistros({ produtoId: '1008', embalagem: 6 });
    expect(gravarRegistro(base, { produtoId: '1008', embalagem: 0 })).toEqual({
      erro: 'Registro do produto 1008: a embalagem precisa ser um número inteiro, de 1 em diante.',
    });
    expect(gravarRegistro(base, { produtoId: '1018', reposicaoSemanas: -1 })).toEqual({
      erro: 'Registro do produto 1018: a reposição precisa ser um número maior que zero.',
    });
    expect(base.registros).toEqual([{ produtoId: '1008', embalagem: 6 }]);
  });

  it('US6: grava só o canal, troca o canal e volta a "sem canal" sem perder a embalagem', () => {
    const so = configDe(gravarRegistro(configuracaoPadrao(), { produtoId: '1001', canal: 'distribuidor' }));
    expect(so.registros).toEqual([{ produtoId: '1001', canal: 'distribuidor' }]);

    const trocado = configDe(gravarRegistro(so, { produtoId: '1001', canal: 'atacadista' }));
    expect(trocado.registros).toEqual([{ produtoId: '1001', canal: 'atacadista' }]);

    const comEmbalagem = configDe(gravarRegistro(trocado, { produtoId: '1001', embalagem: 12, canal: 'atacadista' }));
    const semCanal = configDe(gravarRegistro(comEmbalagem, { produtoId: '1001', embalagem: 12 }));
    expect(semCanal.registros).toEqual([{ produtoId: '1001', embalagem: 12 }]);
  });

  it('US6: um canal inválido é recusado e nada muda', () => {
    const base = comRegistros({ produtoId: '1001', canal: 'distribuidor' });
    expect(gravarRegistro(base, { produtoId: '1001', canal: 'loja' as never })).toEqual({
      erro: 'Registro do produto 1001: o canal precisa ser fornecedor, distribuidor ou atacadista.',
    });
    expect(base.registros).toEqual([{ produtoId: '1001', canal: 'distribuidor' }]);
  });

  it('recusa um registro sem nada para guardar e diz como remover', () => {
    const resultado = gravarRegistro(configuracaoPadrao(), { produtoId: '1008' });
    expect(resultado).toEqual({
      erro: 'O registro do produto 1008 está vazio. Preencha a embalagem, a reposição ou o canal, ou remova o registro.',
    });
  });

  it('remove só o registro do produto pedido', () => {
    const com = comRegistros({ produtoId: '1008', embalagem: 6 }, { produtoId: '1010', embalagem: 6 });
    const depois = removerRegistro(com, '1008');
    expect('config' in depois && depois.config.registros).toEqual([{ produtoId: '1010', embalagem: 6 }]);
    expect(com.registros).toHaveLength(2);
  });

  it('remover um produto sem registro avisa, e nada muda', () => {
    expect(removerRegistro(configuracaoPadrao(), '1008')).toEqual({ erro: 'O produto 1008 não tem registro.' });
  });
});

describe('US4 cenário 2: os registros são lembrados entre as semanas', () => {
  const ENERGETICO = produto('1008', 'ENERGETICO MARCAM 473ML', 'Bebidas', 12.99, 12, 1);
  const PAO = produto('1018', 'PAO DE FORMA MARCAA 400G', 'Mercearia', 9.99, 20, 3);

  it('salvo numa semana, o registro vale na lista da semana seguinte, com outros relatórios', () => {
    const storage = new StorageFalso();
    let config = configuracaoPadrao();
    config = configDe(gravarRegistro(config, { produtoId: '1008', embalagem: 6 }));
    config = configDe(gravarRegistro(config, { produtoId: '1018', reposicaoSemanas: 1.5 }));
    expect(salvarConfiguracao(storage, config)).toBe(true);

    // Outra semana: o aparelho carrega o que estava salvo e os relatórios são outros.
    const carga = carregarConfiguracao(storage);
    expect(carga.ilegivel).toBe(false);
    expect(carga.config.registros).toEqual(config.registros);

    const semanaNova = gerarLista(
      entrada([ENERGETICO, produto('1018', 'PAO DE FORMA MARCAA 400G', 'Mercearia', 9.99, 20, 3)], { '1008': 30, '1018': 40 }, { registros: carga.config.registros }),
    );
    expect(semanaNova.itens.find((item) => item.produtoId === '1008')).toMatchObject({ embalagem: 6, quantidadeSugerida: 6 });
    expect(semanaNova.itens.find((item) => item.produtoId === '1018')?.quantidadeSugerida).toBe(3);
  });

  it('o registro de um produto que sai do planograma continua guardado e volta a valer se o produto voltar', () => {
    const storage = new StorageFalso();
    const config = configDe(gravarRegistro(configuracaoPadrao(), { produtoId: '1008', embalagem: 6 }));
    salvarConfiguracao(storage, config);

    // Semana 2: o energético saiu do planograma. A lista sai sem ele e não mexe no registro.
    const semana2 = carregarConfiguracao(storage).config;
    const listaSemana2 = gerarLista(entrada([PAO], { '1018': 40 }, { registros: semana2.registros }));
    expect(listaSemana2.itens.map((item) => item.produtoId)).toEqual(['1018']);
    expect(semana2.registros).toEqual([{ produtoId: '1008', embalagem: 6 }]);

    // O comprador mexe em outra coisa e salva; o registro do produto ausente segue lá.
    const outroRegistro = configDe(gravarRegistro(semana2, { produtoId: '1018', reposicaoSemanas: 1.5 }));
    salvarConfiguracao(storage, outroRegistro);

    // Semana 3: o produto volta, e a embalagem registrada volta a valer.
    const semana3 = carregarConfiguracao(storage).config;
    expect(semana3.registros.map((r) => r.produtoId)).toEqual(['1008', '1018']);
    const listaSemana3 = gerarLista(entrada([ENERGETICO, PAO], { '1008': 30, '1018': 40 }, { registros: semana3.registros }));
    expect(listaSemana3.itens.find((item) => item.produtoId === '1008')).toMatchObject({ embalagem: 6, quantidadeSugerida: 6 });
  });
});
