import re
import sqlite3
import tempfile
import unittest
from contextlib import ExitStack, closing
from pathlib import Path
from unittest.mock import patch

from flask import Flask

from routes import register_blueprints
from services.user_service import UserService


BASE_DIR = Path(__file__).resolve().parent.parent


class DashboardGreetingTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.database_path = Path(self.temp_dir.name) / "usuarios.db"
        self.app = Flask(
            "fokus-dashboard-greeting-test",
            template_folder=str(BASE_DIR / "templates"),
            static_folder=str(BASE_DIR / "static"),
        )
        self.app.config.update(
            TESTING=True,
            SECRET_KEY="test-secret",
            USER_DATABASE_PATH=str(self.database_path),
        )
        register_blueprints(self.app)
        self.users = UserService(self.database_path)

    def tearDown(self):
        self.temp_dir.cleanup()

    @staticmethod
    def _csrf(client):
        response = client.get("/login")
        token = re.search(rb'name="csrf_token" value="([^"]+)"', response.data)
        if token is None:
            raise AssertionError("Token CSRF nao encontrado no login.")
        return token.group(1).decode()

    def _login(self, client, username, password="senha-segura"):
        with patch("routes.auth.backend.registrar_auditoria"):
            response = client.post(
                "/login",
                data={
                    "usuario": username,
                    "senha": password,
                    "csrf_token": self._csrf(client),
                },
            )
        self.assertEqual(response.status_code, 302)

    @staticmethod
    def _dashboard_dependencies():
        stack = ExitStack()
        stack.enter_context(patch(
            "routes.dashboard.obter_resumo_sistema",
            return_value={"saudacao": "Bom dia"},
        ))
        stack.enter_context(patch(
            "routes.dashboard.obter_timeline_sistema", return_value=[]
        ))
        stack.enter_context(patch(
            "routes.dashboard.planilhas_importadas", return_value=[]
        ))
        stack.enter_context(patch(
            "routes.dashboard.planilha_mais_recente", return_value=None
        ))
        stack.enter_context(patch(
            "routes.dashboard.carregar_configuracoes",
            return_value={"notificacoes_ativas": "0", "versao": "2.0"},
        ))
        stack.enter_context(patch(
            "routes.dashboard._termination_pending_count", return_value=0
        ))
        return stack

    def _create_user(self, display_name, username):
        return self.users.create(
            nome=display_name,
            usuario=username,
            email=f"{username.replace(' ', '.').lower()}@fokus.local",
            senha="senha-segura",
            perfil="consulta",
        )

    def test_greeting_uses_authenticated_username_instead_of_display_name(self):
        users = (
            ("DP - GO", "mariney", "Mariney"),
            ("RH/DP - MS", "carla", "Carla"),
            ("Perfil compartilhado", "maria Eduarda", "Maria Eduarda"),
        )
        for display_name, username, _ in users:
            self._create_user(display_name, username)

        with self._dashboard_dependencies():
            for display_name, username, expected in users:
                with self.subTest(username=username):
                    client = self.app.test_client()
                    self._login(client, username)
                    html = client.get("/dashboard").get_data(as_text=True)
                    self.assertIn(f"Bom dia</span>, {expected}!", html)
                    self.assertNotIn(f"Bom dia</span>, {display_name}!", html)

    def test_admin_greeting_uses_admin_login_instead_of_display_name(self):
        client = self.app.test_client()
        self._login(client, "admin", "admin123")
        with self._dashboard_dependencies():
            html = client.get("/dashboard").get_data(as_text=True)

        self.assertIn("Bom dia</span>, Admin!", html)
        self.assertNotIn("Bom dia</span>, Administrador!", html)

    def test_greeting_falls_back_when_authenticated_username_is_blank(self):
        user = self._create_user("Perfil sem login", "login.temporario")
        with closing(sqlite3.connect(self.database_path)) as connection:
            connection.execute(
                "UPDATE usuarios SET usuario = ? WHERE id = ?", ("   ", user.id)
            )
            connection.commit()

        client = self.app.test_client()
        with client.session_transaction() as browser_session:
            browser_session["user_id"] = user.id
        with self._dashboard_dependencies():
            html = client.get("/dashboard").get_data(as_text=True)

        self.assertIn("Bom dia</span>, Usuário!", html)
        self.assertNotIn("Bom dia</span>, Perfil sem login!", html)


if __name__ == "__main__":
    unittest.main()
